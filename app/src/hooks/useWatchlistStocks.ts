import { useEffect, useState } from 'react';
import { fetchStockMetrics, toListItem } from '../lib/stockMetrics';
import type { StockListItem } from '../types/stock';

/** 종목코드 목록 → 점수·지표가 붙은 종목 목록 (관심종목 탭과 실시간 탭이 함께 쓴다) */
export function useWatchlistStocks(codes: string[]) {
  const [stocks, setStocks] = useState<StockListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const key = codes.join(',');

  useEffect(() => {
    if (!key) {
      setStocks([]);
      return;
    }
    let alive = true;
    setLoading(true);
    fetchStockMetrics(key.split(','))
      .then((rows) => {
        if (alive) setStocks(rows.map(toListItem).sort((a, b) => b.total_score - a.total_score));
      })
      .catch((e) => console.error('종목 지표 조회 실패', e))
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [key]);

  return { stocks, loading };
}
