import { supabase } from './supabase';
import { calculateStockScore } from './scoring';
import type { StockListItem, StockScore } from '../types/stock';

/**
 * 종합점수 원자료 — 테마·스크리너·관심종목·실시간·종목상세가 모두 이 값을 쓴다 (2026-12-22).
 * 어느 화면에서 보든 같은 종목은 같은 점수가 나와야 하므로, 화면별로 따로 조회·계산하지 않는다.
 * DB 의 stock_metrics_mv(일일 수집이 갱신)를 get_stock_metrics() 로 읽는다. 정의: docs/sql/2026-12-22_stock_metrics.sql
 */
export interface StockMetrics {
  stock_code: string;
  stock_name: string;
  market: string;
  sector: string | null;
  trade_date: string | null;
  close: number | null;
  change_pct: number | null;
  per: number | null;               // 0 = 적자
  pbr: number | null;
  div_yield: number | null;
  dps: number | null;
  eps_basis: string | null;
  sector_per: number | null;        // 업종 평균 PER (0 < PER ≤ 100)
  fin_basis: 'ttm' | 'annual' | null;   // ROE·ROA·영업이익률 기준: 최근 4분기 / 연간
  roe: number | null;
  roa: number | null;
  operating_margin: number | null;
  debt_ratio: number | null;        // 최근 사업연도 말
  prev_roe: number | null;          // 1년 전 같은 기준
  prev_operating_margin: number | null;
  prev_pbr: number | null;          // 1년 전 주가·자기자본으로 지금과 같은 식
}

/** codes 생략 = 전 종목 */
export async function fetchStockMetrics(codes?: string[]): Promise<StockMetrics[]> {
  if (codes && codes.length === 0) return [];
  const { data, error } = await supabase.rpc('get_stock_metrics' as never, (codes ? { p_codes: codes } : {}) as never);
  if (error) throw new Error(error.message);
  return ((data as unknown) as StockMetrics[] | null) ?? [];
}

export function scoreFromMetrics(m: StockMetrics): StockScore {
  return calculateStockScore(m.stock_code, {
    roe: m.roe,
    roa: m.roa,
    operatingMargin: m.operating_margin,
    pbr: m.pbr,
    per: m.per,
    sectorAvgPer: m.sector_per,
    prevRoe: m.prev_roe,
    prevOperatingMargin: m.prev_operating_margin,
    prevPbr: m.prev_pbr,
  });
}

export function toListItem(m: StockMetrics): StockListItem {
  return {
    stock_code: m.stock_code,
    stock_name: m.stock_name,
    market: m.market,
    close: m.close ?? 0,
    change_pct: m.change_pct ?? 0,
    per: m.per,
    pbr: m.pbr,
    roe: m.roe,
    debt_ratio: m.debt_ratio,
    div_yield: m.div_yield,
    eps_basis: m.eps_basis,
    total_score: scoreFromMetrics(m).total_score,
  };
}

/** 평균 PER — 적자(0)와 100 초과는 뺀다 (업종 평균과 같은 규칙) */
export function averagePer(items: { per: number | null }[]): number | null {
  const v = items.map((i) => i.per).filter((p): p is number => p != null && p > 0 && p <= 100);
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
}
