/**
 * Platform-agnostic offline queue for pending reports.
 * Mobile wires it to AsyncStorage (persistence) + NetInfo (reconnect trigger).
 * Pure TS so it is unit-tested in Node.
 */

export interface QueueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export interface PendingReportInput {
  photoUri: string; // local file URI (already compressed, copied into app storage)
  lat: number;
  lng: number;
  accuracy?: number | null;
  note?: string | null;
  capturedAt?: string;
}

export type PendingStatus = 'pending' | 'uploading' | 'failed';

export interface PendingReport extends PendingReportInput {
  localId: string;
  createdAt: string;
  attempts: number;
  nextAttemptAt: number; // epoch ms
  status: PendingStatus;
  lastError: string | null;
}

export interface UploadOutcome {
  reportId: string;
  refCode?: string;
}

/** Throw this from an uploader to stop retrying (e.g. photo file missing, 4xx validation error). */
export class NonRetryableError extends Error {
  readonly retryable = false;
}

export interface QueueOptions {
  key?: string;
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  now?: () => number;
  idFactory?: () => string;
}

export interface ProcessSummary {
  uploaded: Array<{ localId: string } & UploadOutcome>;
  retrying: string[];
  failed: string[];
  skipped: number; // not yet due (backoff)
}

type Listener = (items: PendingReport[]) => void;

export class OfflineQueue {
  private readonly key: string;
  private readonly maxAttempts: number;
  private readonly baseDelayMs: number;
  private readonly maxDelayMs: number;
  private readonly now: () => number;
  private readonly idFactory: () => string;
  private listeners = new Set<Listener>();
  private processing: Promise<ProcessSummary> | null = null;
  // serialise read-modify-write cycles so concurrent enqueue/process never drop items
  private chain: Promise<unknown> = Promise.resolve();

  constructor(private readonly storage: QueueStorage, opts: QueueOptions = {}) {
    this.key = opts.key ?? 'broomup.pendingReports.v1';
    this.maxAttempts = opts.maxAttempts ?? 8;
    this.baseDelayMs = opts.baseDelayMs ?? 2_000;
    this.maxDelayMs = opts.maxDelayMs ?? 5 * 60_000;
    this.now = opts.now ?? (() => Date.now());
    this.idFactory = opts.idFactory ?? (() => `local-${this.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  async list(): Promise<PendingReport[]> {
    const raw = await this.storage.getItem(this.key);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as PendingReport[]) : [];
    } catch {
      return []; // corrupted storage should never crash the app
    }
  }

  private async write(items: PendingReport[]): Promise<void> {
    await this.storage.setItem(this.key, JSON.stringify(items));
    this.listeners.forEach((l) => l(items));
  }

  private mutate<T>(fn: (items: PendingReport[]) => { items: PendingReport[]; result: T }): Promise<T> {
    const run = this.chain.then(async () => {
      const { items, result } = fn(await this.list());
      await this.write(items);
      return result;
    });
    this.chain = run.catch(() => undefined);
    return run;
  }

  enqueue(input: PendingReportInput): Promise<PendingReport> {
    const item: PendingReport = {
      ...input,
      capturedAt: input.capturedAt ?? new Date(this.now()).toISOString(),
      localId: this.idFactory(),
      createdAt: new Date(this.now()).toISOString(),
      attempts: 0,
      nextAttemptAt: this.now(),
      status: 'pending',
      lastError: null,
    };
    return this.mutate((items) => ({ items: [...items, item], result: item }));
  }

  remove(localId: string): Promise<void> {
    return this.mutate((items) => ({ items: items.filter((i) => i.localId !== localId), result: undefined }));
  }

  /** Manual retry for items that exhausted their attempts. */
  retry(localId: string): Promise<void> {
    return this.mutate((items) => ({
      items: items.map((i) => (i.localId === localId ? { ...i, status: 'pending', attempts: 0, nextAttemptAt: this.now(), lastError: null } : i)),
      result: undefined,
    }));
  }

  backoffMs(attempts: number): number {
    return Math.min(this.maxDelayMs, this.baseDelayMs * 2 ** Math.max(0, attempts - 1));
  }

  /**
   * Uploads every due item, one at a time (keeps bandwidth low on weak beach signal).
   * Concurrent calls share the same run, so NetInfo firing twice does not double-upload.
   */
  process(uploader: (item: PendingReport) => Promise<UploadOutcome>, opts: { force?: boolean } = {}): Promise<ProcessSummary> {
    if (this.processing) return this.processing;
    this.processing = this.runProcess(uploader, opts.force ?? false).finally(() => {
      this.processing = null;
    });
    return this.processing;
  }

  private async runProcess(uploader: (item: PendingReport) => Promise<UploadOutcome>, force: boolean): Promise<ProcessSummary> {
    const summary: ProcessSummary = { uploaded: [], retrying: [], failed: [], skipped: 0 };
    const snapshot = await this.list();
    for (const item of snapshot) {
      if (item.status === 'failed') continue;
      if (!force && item.nextAttemptAt > this.now()) { summary.skipped++; continue; }
      await this.mutate((items) => ({ items: items.map((i) => (i.localId === item.localId ? { ...i, status: 'uploading' as const } : i)), result: undefined }));
      try {
        const outcome = await uploader(item);
        await this.mutate((items) => ({ items: items.filter((i) => i.localId !== item.localId), result: undefined }));
        summary.uploaded.push({ localId: item.localId, ...outcome });
      } catch (e) {
        const err = e as Error & { retryable?: boolean };
        const attempts = item.attempts + 1;
        const giveUp = err?.retryable === false || attempts >= this.maxAttempts;
        await this.mutate((items) => ({
          items: items.map((i) =>
            i.localId === item.localId
              ? {
                  ...i,
                  attempts,
                  status: giveUp ? ('failed' as const) : ('pending' as const),
                  lastError: err?.message ?? String(e),
                  nextAttemptAt: this.now() + this.backoffMs(attempts),
                }
              : i,
          ),
          result: undefined,
        }));
        (giveUp ? summary.failed : summary.retrying).push(item.localId);
      }
    }
    return summary;
  }

  /** Call on app start: items stuck in "uploading" (app killed mid-upload) go back to pending. */
  recoverInterrupted(): Promise<void> {
    return this.mutate((items) => ({ items: items.map((i) => (i.status === 'uploading' ? { ...i, status: 'pending' } : i)), result: undefined }));
  }
}

/** In-memory storage, used by tests and by the dashboard/web demo. */
export class MemoryStorage implements QueueStorage {
  private m = new Map<string, string>();
  async getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  async setItem(k: string, v: string) { this.m.set(k, v); }
}
