import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useLiveAccess } from './useLiveAccess';
import type { StockListItem } from '../types/stock';

/**
 * 장중 시세 덧입히기 (허용 회원만 — live_quotes 는 is_live_member() 가 막는다)
 *
 * 서울 서버 중계 프로그램이 장중 전 종목을 약 10~20초마다 live_quotes 에 쓰고, 화면은 10초마다 가져온다.
 * 오늘(KST) 갱신된 값만 쓰고, 없으면 기존 종가 데이터를 그대로 둔다.
 * PER·PBR·배당수익률은 이익·자본·배당이 고정이라 가격 비율로 다시 계산한다:
 *   PER_장중 = PER_종가 × 장중가 / 종가 (PBR 동일), 배당수익률 = 종가기준 × 종가 / 장중가
 * 종합점수·스크리너 필터 통과 여부는 종가 기준 그대로 둔다.
 */

export interface IntradayQuote {
  stock_code: string;
  price: number | null;
  change_rate: number | null;
  updated_at: string;
}

const REFRESH_MS = 10_000;   // 12-16: 전 종목 한 바퀴가 ~12초로 줄어 화면 갱신이 지연의 대부분 → 10초
const CHUNK = 150;

function kstDate(d: Date) {
  return new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
}

export function useIntradayQuotes(codes: string[]) {
  const allowed = useLiveAccess();
  const [map, setMap] = useState<Record<string, IntradayQuote>>({});
  const [latest, setLatest] = useState<string | null>(null);
  const key = useMemo(() => [...new Set(codes)].sort().join(','), [codes]);
  const keyRef = useRef(key);
  keyRef.current = key;

  useEffect(() => {
    if (!allowed || !key) {
      setMap({});
      setLatest(null);
      return;
    }
    let alive = true;
    const load = async () => {
      const list = keyRef.current.split(',').filter(Boolean);
      const today = kstDate(new Date());
      const next: Record<string, IntradayQuote> = {};
      let newest: string | null = null;
      for (let i = 0; i < list.length; i += CHUNK) {
        const { data } = await supabase
          .from('live_quotes')
          .select('stock_code, price, change_rate, updated_at')
          .in('stock_code', list.slice(i, i + CHUNK));
        for (const q of (data || []) as IntradayQuote[]) {
          if (q.price == null || kstDate(new Date(q.updated_at)) !== today) continue;
          next[q.stock_code] = q;
          if (!newest || q.updated_at > newest) newest = q.updated_at;
        }
      }
      if (alive) {
        setMap(next);
        setLatest(newest);
      }
    };
    load();
    const t = setInterval(load, REFRESH_MS);
    const onVisible = () => { if (!document.hidden) load(); };   // 폰에서 앱을 다시 열면 바로 갱신
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [allowed, key]);

  return { quotes: map, latest, allowed };
}

/** 종목 리스트에 장중 가격을 덧입힌다 */
export function applyIntraday(stocks: StockListItem[], quotes: Record<string, IntradayQuote>): (StockListItem & { intraday?: boolean })[] {
  if (!Object.keys(quotes).length) return stocks;
  return stocks.map((s) => {
    const q = quotes[s.stock_code];
    if (!q || q.price == null || !(q.price > 0)) return s;
    const base = s.close > 0 ? s.close : null;
    const ratio = base ? q.price / base : null;
    const round2 = (v: number) => Math.round(v * 100) / 100;
    return {
      ...s,
      close: q.price,
      change_pct: q.change_rate ?? s.change_pct,
      // 0 = 적자 표시이므로 그대로 둔다
      per: s.per != null && s.per !== 0 && ratio ? round2(s.per * ratio) : s.per,
      pbr: s.pbr != null && ratio ? round2(s.pbr * ratio) : s.pbr,
      div_yield: s.div_yield != null && ratio ? round2(s.div_yield / ratio) : s.div_yield,
      intraday: true,
    };
  });
}

export function intradayLabel(latest: string | null) {
  if (!latest) return null;
  const d = new Date(latest);
  const hh = String((d.getUTCHours() + 9) % 24).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `장중 ${hh}:${mm}`;
}
