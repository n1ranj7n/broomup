import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryStorage, NonRetryableError, OfflineQueue } from '../src/offlineQueue';

const input = { photoUri: 'file:///photo.jpg', lat: 24.1, lng: 53.43 };

describe('OfflineQueue', () => {
  let now = 1_000_000;
  let storage: MemoryStorage;
  let q: OfflineQueue;
  let n = 0;
  beforeEach(() => {
    now = 1_000_000;
    n = 0;
    storage = new MemoryStorage();
    q = new OfflineQueue(storage, { now: () => now, baseDelayMs: 1000, maxDelayMs: 8000, maxAttempts: 3, idFactory: () => `id${++n}` });
  });

  it('persists enqueued items across instances', async () => {
    await q.enqueue(input);
    await q.enqueue({ ...input, note: 'second' });
    const q2 = new OfflineQueue(storage);
    const items = await q2.list();
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ localId: 'id1', status: 'pending', attempts: 0 });
  });

  it('uploads due items and removes them', async () => {
    await q.enqueue(input);
    const uploader = vi.fn().mockResolvedValue({ reportId: 'r1', refCode: 'BRM-000001' });
    const s = await q.process(uploader);
    expect(uploader).toHaveBeenCalledOnce();
    expect(s.uploaded).toEqual([{ localId: 'id1', reportId: 'r1', refCode: 'BRM-000001' }]);
    expect(await q.list()).toEqual([]);
  });

  it('backs off exponentially after failures and gives up after maxAttempts', async () => {
    await q.enqueue(input);
    const failing = vi.fn().mockRejectedValue(new Error('Network request failed'));
    let s = await q.process(failing);
    expect(s.retrying).toEqual(['id1']);
    let [item] = await q.list();
    expect(item).toMatchObject({ attempts: 1, status: 'pending', lastError: 'Network request failed', nextAttemptAt: now + 1000 });

    s = await q.process(failing); // not due yet
    expect(s.skipped).toBe(1);
    expect(failing).toHaveBeenCalledTimes(1);

    now += 1000;
    await q.process(failing);
    [item] = await q.list();
    expect(item.nextAttemptAt).toBe(now + 2000);

    now += 2000;
    s = await q.process(failing);
    expect(s.failed).toEqual(['id1']);
    [item] = await q.list();
    expect(item.status).toBe('failed');

    now += 100_000;
    await q.process(failing);
    expect(failing).toHaveBeenCalledTimes(3); // failed items are not retried automatically
  });

  it('manual retry resets a failed item', async () => {
    await q.enqueue(input);
    await q.process(vi.fn().mockRejectedValue(new NonRetryableError('photo missing')));
    expect((await q.list())[0].status).toBe('failed');
    await q.retry('id1');
    expect((await q.list())[0]).toMatchObject({ status: 'pending', attempts: 0 });
    const s = await q.process(vi.fn().mockResolvedValue({ reportId: 'r9' }));
    expect(s.uploaded).toHaveLength(1);
  });

  it('non-retryable errors fail immediately', async () => {
    await q.enqueue(input);
    const s = await q.process(vi.fn().mockRejectedValue(new NonRetryableError('400 bad request')));
    expect(s.failed).toEqual(['id1']);
  });

  it('concurrent process() calls share one run (no double upload)', async () => {
    await q.enqueue(input);
    let resolve!: (v: any) => void;
    const uploader = vi.fn().mockImplementation(() => new Promise((r) => (resolve = r)));
    const a = q.process(uploader);
    const b = q.process(uploader);
    await new Promise((r) => setTimeout(r, 0));
    resolve({ reportId: 'r1' });
    const [sa, sb] = await Promise.all([a, b]);
    expect(uploader).toHaveBeenCalledTimes(1);
    expect(sa).toBe(sb);
  });

  it('continues with later items when one fails', async () => {
    await q.enqueue(input);
    await q.enqueue({ ...input, note: 'ok' });
    const uploader = vi.fn().mockImplementation(async (i) => {
      if (!i.note) throw new Error('boom');
      return { reportId: 'r2' };
    });
    const s = await q.process(uploader);
    expect(s.retrying).toEqual(['id1']);
    expect(s.uploaded.map((u) => u.localId)).toEqual(['id2']);
    expect((await q.list()).map((i) => i.localId)).toEqual(['id1']);
  });

  it('does not lose items enqueued while processing', async () => {
    await q.enqueue(input);
    const uploader = vi.fn().mockImplementation(async () => {
      await q.enqueue({ ...input, note: 'added mid-upload' });
      return { reportId: 'r1' };
    });
    await q.process(uploader);
    const items = await q.list();
    expect(items).toHaveLength(1);
    expect(items[0].note).toBe('added mid-upload');
  });

  it('recovers items stuck in uploading after an app kill', async () => {
    await storage.setItem('broomup.pendingReports.v1', JSON.stringify([{ ...input, localId: 'x', createdAt: '', attempts: 0, nextAttemptAt: 0, status: 'uploading', lastError: null }]));
    await q.recoverInterrupted();
    expect((await q.list())[0].status).toBe('pending');
  });

  it('survives corrupted storage', async () => {
    await storage.setItem('broomup.pendingReports.v1', '{not json');
    expect(await q.list()).toEqual([]);
  });

  it('notifies subscribers', async () => {
    const fn = vi.fn();
    q.subscribe(fn);
    await q.enqueue(input);
    expect(fn).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ localId: 'id1' })]));
  });
});
