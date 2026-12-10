import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { AUTHORITY_NAMES, OfflineQueue, balanceOf } from '@broomup/shared';
import type { PendingReport, PendingReportInput, PointsEntry, Report } from '@broomup/shared';
import { t } from '../i18n';
import { backend, type AnalyzeResult, type Session } from './backend';
import { notify } from './notifications';

/** Persistent offline queue (AsyncStorage). Exponential backoff up to 15 min, per design A5. */
export const queue = new OfflineQueue(
  { getItem: (k) => AsyncStorage.getItem(k), setItem: (k, v) => AsyncStorage.setItem(k, v) },
  { maxAttempts: 12, baseDelayMs: 5_000, maxDelayMs: 15 * 60_000 },
);

export type AnalysisState =
  | { phase: 'uploading' }
  | { phase: 'analyzing'; reportId: string; refCode?: string; startedAt: number }
  | { phase: 'done'; reportId: string; refCode?: string; result: AnalyzeResult; seconds: number }
  | { phase: 'error'; reportId?: string; refCode?: string; message: string }
  | { phase: 'queued' };

interface Store {
  ready: boolean;
  session: Session | null;
  refreshSession: () => Promise<void>;
  online: boolean;
  pending: PendingReport[];
  myReports: Report[];
  ledger: PointsEntry[];
  balance: number;
  refresh: () => Promise<void>;
  /** Saves the capture locally first (always), then tries to upload + analyze if online. */
  submitCapture: (input: PendingReportInput) => Promise<string>;
  analysis: Record<string, AnalysisState>;
  syncNow: () => Promise<void>;
  backOnlineMsg: string | null;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState<PendingReport[]>([]);
  const [myReports, setMyReports] = useState<Report[]>([]);
  const [ledger, setLedger] = useState<PointsEntry[]>([]);
  const [analysis, setAnalysis] = useState<Record<string, AnalysisState>>({});
  const [backOnlineMsg, setBackOnlineMsg] = useState<string | null>(null);
  const foreground = useRef<Set<string>>(new Set()); // localIds currently shown on the confirm screen
  const lastStatus = useRef<Record<string, string>>({});

  const setA = (id: string, s: AnalysisState) => setAnalysis((a) => ({ ...a, [id]: s }));

  const refresh = useCallback(async () => {
    try {
      const [r, l] = await Promise.all([backend.myReports(), backend.ledger()]);
      setMyReports(r);
      setLedger(l);
      r.forEach((x) => { lastStatus.current[x.id] ??= x.status; });
    } catch {
      // offline: keep cached state
    }
  }, []);

  const refreshSession = useCallback(async () => {
    setSession(await backend.getSession());
    await refresh();
  }, [refresh]);

  const runAnalysis = useCallback(async (localId: string, reportId: string, refCode?: string) => {
    const startedAt = Date.now();
    setA(localId, { phase: 'analyzing', reportId, refCode, startedAt });
    try {
      const result = await backend.analyze(reportId);
      setA(localId, { phase: 'done', reportId, refCode, result, seconds: Math.round((Date.now() - startedAt) / 100) / 10 });
    } catch (e) {
      setA(localId, { phase: 'error', reportId, refCode, message: (e as Error).message });
    }
    refresh();
  }, [refresh]);

  const process = useCallback(async (force = false) => {
    const summary = await queue.process(async (item) => {
      if (foreground.current.has(item.localId)) setA(item.localId, { phase: 'uploading' });
      return backend.uploadReport(item);
    }, { force });
    for (const u of summary.uploaded) {
      runAnalysis(u.localId, u.reportId, u.refCode);
      if (!foreground.current.has(u.localId)) {
        notify('BroomUp', t('push.sent', { place: t('queued.unchecked'), ref: u.refCode ?? '' }), { reportId: u.reportId });
      }
    }
    for (const id of [...summary.retrying, ...summary.failed]) {
      if (foreground.current.has(id)) setA(id, { phase: 'queued' });
    }
    return summary;
  }, [runAnalysis]);

  // boot
  useEffect(() => {
    (async () => {
      await queue.recoverInterrupted();
      setPending(await queue.list());
      setSession(await backend.getSession());
      await refresh();
      setReady(true);
    })();
    const unsubQ = queue.subscribe(setPending);
    return () => { unsubQ(); };
  }, [refresh]);

  // connectivity: retry on reconnect and on app foreground (design A5)
  useEffect(() => {
    let wasOnline = true;
    const unsub = NetInfo.addEventListener((s) => {
      const on = Boolean(s.isConnected && s.isInternetReachable !== false);
      setOnline(on);
      if (on && !wasOnline) {
        queue.list().then((items) => {
          if (items.length) {
            setBackOnlineMsg(t('offline.back', { n: items.length }));
            setTimeout(() => setBackOnlineMsg(null), 3000);
          }
        });
        process(true);
      }
      wasOnline = on;
    });
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') process(); });
    const timer = setInterval(() => process(), 30_000);
    return () => { unsub(); sub.remove(); clearInterval(timer); };
  }, [process]);

  // realtime status changes -> local notification with the design B-copy
  useEffect(() => {
    if (!session) return;
    return backend.subscribeMine((r) => {
      setMyReports((prev) => prev.map((x) => (x.id === r.id ? { ...x, ...r } : x)));
      const prev = lastStatus.current[r.id];
      lastStatus.current[r.id] = r.status;
      if (prev && prev !== r.status) {
        const authority = r.authority_code ? AUTHORITY_NAMES[r.authority_code] : 'the crew';
        const place = r.location_label ?? 'the beach';
        const body = r.status === 'verified' ? t('push.verified', { ref: r.ref_code })
          : r.status === 'assigned' ? t('push.assigned', { ref: r.ref_code, authority })
          : r.status === 'cleared' ? t('push.cleared', { ref: r.ref_code, place }) : null;
        if (body) notify('BroomUp', body, { reportId: r.id });
        backend.ledger().then(setLedger).catch(() => undefined);
      }
    });
  }, [session]);

  const submitCapture = useCallback(async (input: PendingReportInput) => {
    const item = await queue.enqueue(input);
    foreground.current.add(item.localId);
    const net = await NetInfo.fetch();
    if (net.isConnected && net.isInternetReachable !== false) {
      setA(item.localId, { phase: 'uploading' });
      process(true);
    } else {
      setA(item.localId, { phase: 'queued' });
    }
    return item.localId;
  }, [process]);

  const syncNow = useCallback(async () => { await process(true); }, [process]);

  const value = useMemo<Store>(() => ({
    ready, session, refreshSession, online, pending, myReports, ledger, balance: balanceOf(ledger), refresh,
    submitCapture, analysis, syncNow, backOnlineMsg,
  }), [ready, session, refreshSession, online, pending, myReports, ledger, refresh, submitCapture, analysis, syncNow, backOnlineMsg]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}
