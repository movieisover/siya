import { useEffect, useState } from 'react';
import { fetchStockMetrics, toListItem } from '../lib/stockMetrics';
import type { ScreenerFilters, StockListItem } from '../types/stock';

export function useScreenerStocks(filters: ScreenerFilters | null) {
  const [stocks, setStocks] = useState<StockListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const key = JSON.stringify(filters);

  useEffect(() => {
    const f = JSON.parse(key) as ScreenerFilters | null;
    if (!f) {
      setStocks([]);
      setTotalCount(0);
      return;
    }
    let alive = true;
    setLoading(true);
    fetchStockMetrics()
      .then((rows) => {
        if (!alive) return;
        // 자격 필터: 값이 없는 종목은 통과하지 못한다 (배당은 0% 조건일 때만 예외). PER 0 = 적자
        const pass = rows.filter((m) =>
          (f.market === 'ALL' || m.market === f.market) &&
          m.roe !== null && m.roe >= f.roeMin &&
          m.per !== null && m.per > 0 && m.per <= f.perMax &&
          m.pbr !== null && m.pbr <= f.pbrMax &&
          m.debt_ratio !== null && m.debt_ratio <= f.debtMax &&
          (m.div_yield === null || m.div_yield >= f.divYieldMin));
        setTotalCount(pass.length);
        setStocks(pass.map(toListItem).sort((a, b) => b.total_score - a.total_score));
      })
      .catch((e) => console.error('스크리너 조회 실패', e))
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [key]);

  return { stocks, loading, totalCount };
}
