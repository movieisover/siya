import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { fetchStockMetrics, scoreFromMetrics, type StockMetrics } from '../lib/stockMetrics';
import { calculateStockScore } from '../lib/scoring';
import type { Stock, PriceDaily, Valuation, Financials, StockScore, Technical } from '../types/stock';

export interface SectorAvg {
  per: number | null;
  pbr: number | null;
  roe: number | null;
}

export interface Week52Range {
  high: number;
  low: number;
}

export interface CompetitorItem {
  stock_code: string;
  stock_name: string;
  roe: number | null;
  per: number | null;
  pbr: number | null;
  operating_margin: number | null;
  isSelf: boolean;
}

export interface CompetitorsData {
  items: CompetitorItem[];
  sectorAverage: {
    roe: number | null;
    per: number | null;
    pbr: number | null;
    operating_margin: number | null;
  };
}

export interface DividendItem {
  record_date: string;
  payment_date: string | null;
  dividend_per_share: number;
  dividend_type: string | null;
  stock_kind: string;
}

export interface StockDetailData {
  stock: Stock;
  price: PriceDaily | null;
  valuation: Valuation | null;
  financials: Financials[];
  technical: Technical | null;
  /** 점수 원자료 — ROE·ROA·영업이익률은 최근 4분기(fin_basis='ttm') 기준 */
  metrics: StockMetrics | null;
  score: StockScore;
  sectorAvg: SectorAvg;
  week52: Week52Range | null;
  competitors: CompetitorsData | null;
  dividends: DividendItem[];
}

export function useStockDetail(stockCode: string | null) {
  const [data, setData] = useState<StockDetailData | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!stockCode) {
      setData(null);
      return;
    }
    let alive = true;      // 종목을 빠르게 바꿀 때 늦게 온 이전 종목 결과가 덮어쓰지 않게
    loadDetail(stockCode, () => alive);
    return () => { alive = false; };
  }, [stockCode]);

  async function loadDetail(code: string, isAlive: () => boolean) {
    setLoading(true);

    // 1. 기본 데이터 병렬 fetch
    const [stockRes, priceRes, valRes, finRes, techRes, week52Res, divRes] = await Promise.all([
      supabase.from('stocks').select('*').eq('stock_code', code).single(),
      supabase.from('price_daily').select('*').eq('stock_code', code).order('trade_date', { ascending: false }).limit(1).single(),
      supabase.from('valuation').select('*').eq('stock_code', code).order('trade_date', { ascending: false }).limit(1).single(),
      supabase.from('financials').select('*').eq('stock_code', code).eq('fiscal_quarter', 'FY').order('fiscal_year', { ascending: false }).limit(3),
      supabase.from('technical').select('*').eq('stock_code', code).order('trade_date', { ascending: false }).limit(1).single(),
      supabase.from('price_daily').select('high, low').eq('stock_code', code).order('trade_date', { ascending: false }).limit(252),
      supabase.from('dividend_schedule').select('record_date, payment_date, dividend_per_share, dividend_type, stock_kind').eq('stock_code', code).order('record_date', { ascending: false }).limit(12),
    ]);

    if (!isAlive()) return;
    if (!stockRes.data) {
      setData(null);
      setLoading(false);
      return;
    }

    const stock = stockRes.data as Stock;
    const price = (priceRes.data as PriceDaily) ?? null;
    const valuation = (valRes.data as Valuation) ?? null;
    const financials = (finRes.data as Financials[]) ?? [];
    const technical = (techRes.data as Technical) ?? null;

    // 52주 고/저 계산 (최근 252거래일 ≈ 52주)
    const week52 = computeWeek52(week52Res.data as Array<{ high: number | null; low: number | null }> | null);

    // 배당 일정 (최근 12건, 내림차순)
    const dividends = (divRes.data as DividendItem[] | null) ?? [];

    // 2. 점수 원자료 — 이 종목 + 같은 업종 전체
    let sectorRows: StockMetrics[] = [];
    let metrics: StockMetrics | null = null;
    try {
      const { data: peers } = stock.sector
        ? await supabase.from('stocks').select('stock_code').eq('sector', stock.sector).eq('is_active', true)
        : { data: [] as { stock_code: string }[] };
      const codes = [...new Set([code, ...(peers ?? []).map((p) => p.stock_code)])];
      const rows = await fetchStockMetrics(codes);
      metrics = rows.find((r) => r.stock_code === code) ?? null;
      sectorRows = stock.sector ? rows.filter((r) => r.sector === stock.sector) : [];
    } catch (e) {
      console.error('점수 원자료 조회 실패', e);
    }
    if (!isAlive()) return;

    // 3. 업종 평균·경쟁사 비교, 종합점수 (어느 화면에서 열어도 같은 값)
    const avg = averageOf(sectorRows);
    const sectorAvg: SectorAvg = { per: metrics?.sector_per ?? avg.per, pbr: avg.pbr, roe: avg.roe };
    const competitors = buildCompetitors(sectorRows, code, avg);
    const score = metrics ? scoreFromMetrics(metrics) : calculateStockScore(code, EMPTY_SCORE);

    setData({ stock, price, valuation, financials, technical, metrics, score, sectorAvg, week52, competitors, dividends });
    setLoading(false);
  }

  return { data, loading };
}

function computeWeek52(
  rows: Array<{ high: number | null; low: number | null }> | null
): Week52Range | null {
  if (!rows || rows.length === 0) return null;
  const highs = rows.map((r) => r.high).filter((v): v is number => v !== null && v > 0);
  const lows = rows.map((r) => r.low).filter((v): v is number => v !== null && v > 0);
  if (highs.length === 0 || lows.length === 0) return null;
  return { high: Math.max(...highs), low: Math.min(...lows) };
}

const EMPTY_SCORE = {
  roe: null, roa: null, operatingMargin: null, pbr: null, per: null, sectorAvgPer: null,
  prevRoe: null, prevOperatingMargin: null, prevPbr: null,
};

/** 업종 평균 (이상치 제외: 0<PER≤100, 0<PBR≤10, |ROE·영업이익률|<100) */
function averageOf(rows: StockMetrics[]) {
  const mean = (vals: (number | null)[], ok: (v: number) => boolean, digits: number) => {
    const v = vals.filter((x): x is number => x !== null && ok(x));
    return v.length ? Number((v.reduce((a, b) => a + b, 0) / v.length).toFixed(digits)) : null;
  };
  return {
    roe: mean(rows.map((r) => r.roe), (v) => Math.abs(v) < 100, 1),
    per: mean(rows.map((r) => r.per), (v) => v > 0 && v <= 100, 1),
    pbr: mean(rows.map((r) => r.pbr), (v) => v > 0 && v <= 10, 2),
    operating_margin: mean(rows.map((r) => r.operating_margin), (v) => Math.abs(v) < 100, 1),
  };
}

/** 업종 내 품질+밸류에이션(70점) 상위 5개 — 선택 종목이 없으면 마지막 자리에 넣는다 */
function buildCompetitors(rows: StockMetrics[], code: string, avg: CompetitorsData['sectorAverage']): CompetitorsData | null {
  if (rows.length === 0) return null;
  const ranked = rows
    .map((m) => {
      const s = scoreFromMetrics(m);
      return { m, s: s.quality_score + s.valuation_score };
    })
    .sort((a, b) => b.s - a.s)
    .map((x) => x.m);
  let top = ranked.slice(0, 5);
  if (!top.some((m) => m.stock_code === code)) {
    const self = ranked.find((m) => m.stock_code === code);
    if (self) top = [...top.slice(0, 4), self];
  }
  return {
    items: top.map((m) => ({
      stock_code: m.stock_code, stock_name: m.stock_name, roe: m.roe, per: m.per, pbr: m.pbr,
      operating_margin: m.operating_margin, isSelf: m.stock_code === code,
    })),
    sectorAverage: avg,
  };
}
