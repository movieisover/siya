import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
  calculateThemeReliability,
  calculateThemeTiming,
} from '../lib/scoring';
import { fetchStockMetrics, toListItem } from '../lib/stockMetrics';
import type {
  ThemeReliability,
  ThemeTiming,
  StockListItem,
} from '../types/stock';

// ── 테마별 신뢰도 + 타이밍 데이터 ──

export interface ThemeAnalysis {
  reliability: ThemeReliability;
  timing: ThemeTiming;
}

/** 모든 테마의 신뢰도/타이밍을 한번에 계산 */
export function useThemeAnalysis(themeIds: number[]) {
  const [analyses, setAnalyses] = useState<Record<number, ThemeAnalysis>>({});
  const [loading, setLoading] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (themeIds.length === 0) return;
    loadAllThemeAnalyses(themeIds);
  }, [themeIds.join(','), refreshKey]);

  function reload() {
    setRefreshKey((k) => k + 1);
  }

  async function loadAllThemeAnalyses(ids: number[]) {
    setLoading(true);
    const result: Record<number, ThemeAnalysis> = {};

    // 각 테마에 매핑된 종목코드 조회 (사용자별 개인화 테이블)
    const { data: allMappings } = await supabase
      .from('user_stock_themes')
      .select('user_theme_id, stock_code')
      .in('user_theme_id', ids);

    if (!allMappings || allMappings.length === 0) {
      setAnalyses({});
      setLoading(false);
      return;
    }

    // 테마별 종목코드 그룹핑
    const themeStocks: Record<number, string[]> = {};
    for (const m of allMappings) {
      if (!themeStocks[m.user_theme_id]) themeStocks[m.user_theme_id] = [];
      themeStocks[m.user_theme_id].push(m.stock_code);
    }

    const allCodes = [...new Set(allMappings.map((m) => m.stock_code))];

    // 병렬로 데이터 fetch
    const [priceResult, techResult, investorResult] = await Promise.all([
      fetchLatestPrices(allCodes),
      fetchLatestTechnical(allCodes),
      fetchInvestorTrading(allCodes),
    ]);

    // 20일 평균 거래량 fetch (별도)
    const avgVolumes = await fetchAvgVolumes(allCodes);

    for (const themeId of ids) {
      const codes = themeStocks[themeId] || [];
      if (codes.length === 0) {
        // 종목이 없는 테마는 분석 데이터 없음 (ThemeCard에서 "데이터 없음"으로 표시)
        continue;
      }

      // 거래량 증가율 계산 (테마 평균)
      let volumeIncreases: number[] = [];
      for (const code of codes) {
        const latest = priceResult[code];
        const avg = avgVolumes[code];
        if (latest && avg && avg > 0) {
          volumeIncreases.push(((latest.volume - avg) / avg) * 100);
        }
      }
      const avgVolumeIncrease = volumeIncreases.length > 0
        ? volumeIncreases.reduce((a, b) => a + b, 0) / volumeIncreases.length
        : 0;

      // 수급 점수: 5일 누적 순매수 합계 (억원)
      let totalNetBuy = 0;
      for (const code of codes) {
        const trading = investorResult[code];
        if (trading) {
          totalNetBuy += trading.totalNetBuy;
        }
      }
      const netBuyBillion = totalNetBuy / 100; // 백만원 → 억원

      // 동반상승 비율
      let risingCount = 0;
      for (const code of codes) {
        const p = priceResult[code];
        if (p && p.changePct > 0) risingCount++;
      }
      const risingPercent = codes.length > 0 ? (risingCount / codes.length) * 100 : 0;

      const reliability = calculateThemeReliability(themeId, avgVolumeIncrease, netBuyBillion, risingPercent);

      // 타이밍: RSI 평균, MACD 골든크로스 비율
      let rsiValues: number[] = [];
      let goldenCrossCount = 0;
      let techCount = 0;
      for (const code of codes) {
        const tech = techResult[code];
        if (tech) {
          if (tech.rsi !== null) rsiValues.push(tech.rsi);
          if (tech.macd !== null && tech.macdSignal !== null) {
            techCount++;
            if (tech.macd > tech.macdSignal) goldenCrossCount++;
          }
        }
      }
      const avgRsi = rsiValues.length > 0
        ? rsiValues.reduce((a, b) => a + b, 0) / rsiValues.length
        : 50;
      const gcRatio = techCount > 0 ? (goldenCrossCount / techCount) * 100 : 50;

      const timing = calculateThemeTiming(themeId, avgRsi, gcRatio);

      result[themeId] = { reliability, timing };
    }

    setAnalyses(result);
    setLoading(false);
  }

  return { analyses, loading, reload };
}

// ── 테마 종목 리스트 (재무지표 포함) ──

export function useThemeStocks(themeId: number | null) {
  const [stocks, setStocks] = useState<StockListItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (themeId) {
      loadThemeStocks(themeId);
    } else {
      setStocks([]);
    }
  }, [themeId]);

  // 편집 모드에서 종목 추가/제거 시 리로드
  useEffect(() => {
    function handleChanged() {
      if (themeId) loadThemeStocks(themeId);
    }
    window.addEventListener('theme-stocks-changed', handleChanged);
    return () => window.removeEventListener('theme-stocks-changed', handleChanged);
  }, [themeId]);

  async function loadThemeStocks(id: number) {
    setLoading(true);

    // 1. 테마에 속한 종목코드 (사용자별 개인화 테이블)
    const { data: mappings } = await supabase
      .from('user_stock_themes')
      .select('stock_code')
      .eq('user_theme_id', id);

    if (!mappings || mappings.length === 0) {
      setStocks([]);
      setLoading(false);
      return;
    }

    // 2. 점수·지표 (모든 화면 공용 원자료) — 종합점수 내림차순
    try {
      const rows = await fetchStockMetrics(mappings.map((m) => m.stock_code));
      setStocks(rows.map(toListItem).sort((a, b) => b.total_score - a.total_score));
    } catch (e) {
      console.error('테마 종목 조회 실패', e);
      setStocks([]);
    }
    setLoading(false);
  }

  return { stocks, loading };
}

// ── 데이터 fetch 헬퍼 함수 ──

interface PriceInfo {
  close: number;
  volume: number;
  changePct: number;
}

async function fetchLatestPrices(codes: string[]): Promise<Record<string, PriceInfo>> {
  const result: Record<string, PriceInfo> = {};
  // 최신 1일치 시세 - stock_code별 최신 레코드
  const { data } = await supabase
    .from('price_daily')
    .select('stock_code, close, volume, change_pct, trade_date')
    .in('stock_code', codes)
    .order('trade_date', { ascending: false });

  if (data) {
    for (const row of data) {
      if (!result[row.stock_code]) {
        result[row.stock_code] = {
          close: row.close,
          volume: row.volume ?? 0,
          changePct: row.change_pct ?? 0,
        };
      }
    }
  }
  return result;
}

async function fetchAvgVolumes(codes: string[]): Promise<Record<string, number>> {
  const result: Record<string, number> = {};
  // 최근 20일 거래량 평균을 계산하기 위해 최근 20일 데이터 fetch
  const { data } = await supabase
    .from('price_daily')
    .select('stock_code, volume, trade_date')
    .in('stock_code', codes)
    .order('trade_date', { ascending: false })
    .limit(codes.length * 25); // 종목당 ~25일분

  if (data) {
    const volumesByCode: Record<string, number[]> = {};
    for (const row of data) {
      if (!volumesByCode[row.stock_code]) volumesByCode[row.stock_code] = [];
      if (volumesByCode[row.stock_code].length < 20) {
        volumesByCode[row.stock_code].push(row.volume ?? 0);
      }
    }
    for (const [code, volumes] of Object.entries(volumesByCode)) {
      // 최신 1일은 제외하고 나머지로 평균 (최신일 대비 비교용)
      if (volumes.length > 1) {
        const past = volumes.slice(1);
        result[code] = past.reduce((a, b) => a + b, 0) / past.length;
      }
    }
  }
  return result;
}

interface TechInfo {
  rsi: number | null;
  macd: number | null;
  macdSignal: number | null;
}

async function fetchLatestTechnical(codes: string[]): Promise<Record<string, TechInfo>> {
  const result: Record<string, TechInfo> = {};
  const { data } = await supabase
    .from('technical')
    .select('stock_code, rsi_14, macd, macd_signal, trade_date')
    .in('stock_code', codes)
    .order('trade_date', { ascending: false });

  if (data) {
    for (const row of data) {
      if (!result[row.stock_code]) {
        result[row.stock_code] = {
          rsi: row.rsi_14,
          macd: row.macd,
          macdSignal: row.macd_signal,
        };
      }
    }
  }
  return result;
}

interface InvestorInfo {
  totalNetBuy: number; // 5일 누적 (기관+외국인) 원 단위
}

async function fetchInvestorTrading(codes: string[]): Promise<Record<string, InvestorInfo>> {
  const result: Record<string, InvestorInfo> = {};
  // 최근 5일 수급 데이터
  const { data } = await supabase
    .from('investor_trading')
    .select('stock_code, inst_net_buy, foreign_net_buy, trade_date')
    .in('stock_code', codes)
    .order('trade_date', { ascending: false })
    .limit(codes.length * 5);

  if (data) {
    const byCode: Record<string, number> = {};
    const countByCode: Record<string, number> = {};
    for (const row of data) {
      if (!countByCode[row.stock_code]) countByCode[row.stock_code] = 0;
      if (countByCode[row.stock_code] >= 5) continue;
      countByCode[row.stock_code]++;
      byCode[row.stock_code] = (byCode[row.stock_code] ?? 0) + row.inst_net_buy + row.foreign_net_buy;
    }
    for (const [code, total] of Object.entries(byCode)) {
      result[code] = { totalNetBuy: total };
    }
  }
  return result;
}
