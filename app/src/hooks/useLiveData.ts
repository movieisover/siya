import { useEffect, useRef, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';

/**
 * 실시간 대시보드 데이터 (A안)
 * - 처음 열 때: live_quotes / live_market 스냅샷 조회
 * - 이후: private Broadcast 채널 'siya:live' 로 1초마다 바뀐 값만 수신
 * - 보조: 15초마다 스냅샷 재조회 (브로드캐스트가 끊겨도 화면이 멈추지 않게)
 * 데이터는 서울 서버의 중계 프로그램(src/live/live_relay.py)이 장중에만 보낸다.
 */

export interface LiveQuote {
  stock_code: string;
  price: number | null;
  change: number | null;
  change_rate: number | null;
  sign: string | null;
  open: number | null;
  high: number | null;
  low: number | null;
  volume: number | null;
  trade_value: number | null;
  exec_time: string | null;
  source: 'ws' | 'rest' | null;
  updated_at: string;
}

export interface IndexSnap { code: string; name: string; value: number | null; change: number | null; change_rate: number | null; trade_value: number | null; up: number | null; down: number | null; flat: number | null; }
export interface FuturesSnap { code: string; name: string; price: number | null; change: number | null; change_rate: number | null; volume: number | null; trade_value: number | null; open_interest: number | null; oi_change: number | null; basis: number | null; }
export interface InvestorSnap { foreign: number | null; institution: number | null; individual: number | null; }
export interface ProgramSnap { index: string; time: string; arbt_net: number | null; nabt_net: number | null; total_net: number | null; }
export interface RankItem { code?: string; name: string; change_rate?: number; avg_rate?: number; market?: string; up?: number; count?: number; price?: number | null; }
/** 강한(약한) 테마·업종마다 가장 많이 오른(내린) 종목 1개 */
export interface LeaderItem { group: string; code: string; name: string; change_rate: number }
export interface Strength { strong: RankItem[]; weak: RankItem[]; leaders_up?: LeaderItem[]; leaders_down?: LeaderItem[] }
export interface RelayStatus { ws_connected: boolean; ws_stocks: number; rest_stocks: number; rejected: string[]; lag_sec: number | null; last_tick: string | null; errors: number; heartbeat: string; sweep_sec?: number | null; stopped?: boolean; session_end?: string; }

export interface LiveMarket {
  indices?: Record<string, IndexSnap>;
  futures?: FuturesSnap;
  usd?: FuturesSnap;            // KRX 미국달러선물 근월물 (5초)
  investors?: { kospi?: InvestorSnap; kosdaq?: InvestorSnap; futures?: InvestorSnap };
  program?: Record<string, ProgramSnap>;
  sectors?: Strength;
  themes?: Strength;
  movers?: { up?: RankItem[]; down?: RankItem[] };
  status?: RelayStatus;
}

export function useLiveData(codes: string[]) {
  const [quotes, setQuotes] = useState<Record<string, LiveQuote>>({});
  const [market, setMarket] = useState<LiveMarket>({});
  const [marketUpdated, setMarketUpdated] = useState<Record<string, string>>({});
  const [fx, setFx] = useState<{ rate: number; date: string } | null>(null);
  const [channelOk, setChannelOk] = useState(false);
  const codesKey = codes.join(',');
  const codesRef = useRef(codes);
  codesRef.current = codes;

  const loadSnapshot = useCallback(async () => {
    const list = codesRef.current;
    if (list.length > 0) {
      const { data } = await supabase.from('live_quotes').select('*').in('stock_code', list);
      if (data) {
        setQuotes((prev) => {
          const next = { ...prev };
          for (const q of data as LiveQuote[]) {
            const old = next[q.stock_code];
            if (!old || old.updated_at <= q.updated_at) next[q.stock_code] = q;
          }
          return next;
        });
      }
    }
    const { data: m } = await supabase.from('live_market').select('key, data, updated_at');
    if (m) {
      const obj: Record<string, unknown> = {};
      const upd: Record<string, string> = {};
      for (const r of m as { key: string; data: unknown; updated_at: string }[]) {
        obj[r.key] = r.data;
        upd[r.key] = r.updated_at;
      }
      setMarket((prev) => ({ ...prev, ...(obj as LiveMarket) }));
      setMarketUpdated((prev) => ({ ...prev, ...upd }));
    }
  }, []);

  // 스냅샷 + 15초 보조 갱신
  useEffect(() => {
    loadSnapshot();
    const t = setInterval(loadSnapshot, 15000);
    const onVisible = () => { if (!document.hidden) loadSnapshot(); };   // 폰에서 앱을 다시 열면 바로 갱신
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVisible); };
  }, [loadSnapshot, codesKey]);

  // 환율: 실시간 소스가 없어 최근 매매기준율(일간)을 표시
  useEffect(() => {
    supabase.from('fx_daily').select('trade_date, rate').order('trade_date', { ascending: false }).limit(1)
      .then(({ data }) => {
        if (data && data[0]) setFx({ rate: Number(data[0].rate), date: data[0].trade_date });
      });
  }, []);

  // 실시간 브로드캐스트 구독 (로그인 사용자만 — realtime.messages RLS)
  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;
    (async () => {
      await supabase.realtime.setAuth();
      if (cancelled) return;
      channel = supabase
        .channel('siya:live', { config: { private: true } })
        .on('broadcast', { event: 'tick' }, ({ payload }) => {
          const p = payload as { q?: LiveQuote[]; m?: LiveMarket; t?: string };
          if (p.q && p.q.length) {
            setQuotes((prev) => {
              const next = { ...prev };
              for (const q of p.q!) next[q.stock_code] = q;
              return next;
            });
          }
          if (p.m && Object.keys(p.m).length) {
            setMarket((prev) => ({ ...prev, ...p.m }));
            const now = new Date().toISOString();
            setMarketUpdated((prev) => {
              const next = { ...prev };
              for (const k of Object.keys(p.m!)) next[k] = now;
              return next;
            });
          }
        })
        .subscribe((status) => setChannelOk(status === 'SUBSCRIBED'));
    })();
    return () => {
      cancelled = true;
      if (channel) supabase.removeChannel(channel);
    };
  }, []);

  return { quotes, market, marketUpdated, fx, channelOk, reload: loadSnapshot };
}
