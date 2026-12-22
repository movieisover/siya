import { useState, useEffect, useRef } from 'react';
import type { AppMode } from '../../App';
import type { ScreenerFilters } from '../../types/stock';
import { useThemeStocks } from '../../hooks/useThemeData';
import { useScreenerStocks } from '../../hooks/useScreenerStocks';
import { useWatchlistStocks } from '../../hooks/useWatchlistStocks';
import type { useUserThemes } from '../../hooks/useUserThemes';
import { supabase } from '../../lib/supabase';
import CandleChart from '../stock-detail/CandleChart';
import SupplyChart from '../stock-detail/SupplyChart';
import { EpsBasisBadge } from '../common/EpsBasisBadge';
import { averagePer } from '../../lib/stockMetrics';
import { useIntradayQuotes, applyIntraday, intradayLabel } from '../../hooks/useIntradayQuotes';

interface CenterPanelProps {
  mode: AppMode;
  selectedThemeId: number | null;
  selectedStockCode: string | null;
  screenerFilters: ScreenerFilters | null;
  watchlistCodes: string[];
  onStockSelect: (code: string) => void;
  editMode: boolean;
  userThemes: ReturnType<typeof useUserThemes>;
}

type SortKey = 'stock_name' | 'total_score' | 'per' | 'pbr' | 'roe' | 'close' | 'change_pct' | 'debt_ratio' | 'div_yield';
type SortDir = 'asc' | 'desc';

export default function CenterPanel({ mode, selectedThemeId, selectedStockCode, screenerFilters, watchlistCodes, onStockSelect, editMode, userThemes }: CenterPanelProps) {
  const { stocks: themeStocks, loading: themeLoading } = useThemeStocks(mode === 'theme' ? selectedThemeId : null);
  const { stocks: screenerStocks, loading: screenerLoading, totalCount } = useScreenerStocks(mode === 'screener' ? screenerFilters : null);
  const { stocks: watchStocks, loading: watchLoading } = useWatchlistStocks(mode === 'watchlist' ? watchlistCodes : []);

  const baseStocks = mode === 'theme' ? themeStocks : mode === 'screener' ? screenerStocks : watchStocks;
  // 장중 시세 (허용 회원만, 오늘 갱신분만) — 가격·등락률·PER·PBR·배당을 덧입힌다. 점수·필터는 종가 기준.
  const { quotes: intraday, latest: intradayLatest } = useIntradayQuotes(baseStocks.map((s) => s.stock_code));
  const stocks = applyIntraday(baseStocks, intraday);
  const intradayTag = intradayLabel(intradayLatest);
  const loading = mode === 'theme' ? themeLoading : mode === 'screener' ? screenerLoading : watchLoading;

  const [sortKey, setSortKey] = useState<SortKey>('total_score');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [chartMode, setChartMode] = useState<'candle' | 'supply'>('candle');

  // 편집 모드: 종목 검색
  const [stockSearch, setStockSearch] = useState('');
  const [searchResults, setSearchResults] = useState<Array<{ stock_code: string; stock_name: string; market: string }>>([]);
  const [searchFocused, setSearchFocused] = useState(false);
  const searchTimeout = useRef<any>(null);

  // 종목 검색 디바운스 (2글자 이상)
  useEffect(() => {
    if (!stockSearch.trim() || stockSearch.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    searchTimeout.current = setTimeout(async () => {
      const query = stockSearch.trim();
      const { data } = await supabase
        .from('stocks')
        .select('stock_code, stock_name, market')
        .or(`stock_name.ilike.%${query}%,stock_code.ilike.%${query}%`)
        .eq('is_active', true)
        .order('stock_name');
      setSearchResults(data || []);
    }, 300);
    return () => { if (searchTimeout.current) clearTimeout(searchTimeout.current); };
  }, [stockSearch]);

  // 종목 추가
  async function handleAddStock(stockCode: string) {
    if (!selectedThemeId) return;
    const ok = await userThemes.addStock(selectedThemeId, stockCode);
    if (ok) {
      setStockSearch('');
      setSearchResults([]);
      // 테마 종목 리스트 리로드 트리거
      window.dispatchEvent(new Event('theme-stocks-changed'));
    }
  }

  // 종목 제거
  async function handleRemoveStock(stockCode: string) {
    if (!selectedThemeId) return;
    const ok = await userThemes.removeStock(selectedThemeId, stockCode);
    if (ok) {
      window.dispatchEvent(new Event('theme-stocks-changed'));
    }
  }

  function handleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir(sortDir === 'desc' ? 'asc' : 'desc');
    } else {
      setSortKey(key);
      setSortDir(key === 'stock_name' ? 'asc' : 'desc');
    }
  }

  const sorted = [...stocks].sort((a, b) => {
    let av = a[sortKey];
    let bv = b[sortKey];
    // PER 적자(0 폴백)는 '저평가'가 아니라 측정불가 → null처럼 맨 뒤로
    if (sortKey === 'per') {
      if (av === 0) av = null;
      if (bv === 0) bv = null;
    }
    if (av === null || av === undefined) return 1;
    if (bv === null || bv === undefined) return -1;
    const cmp = typeof av === 'string' ? av.localeCompare(bv as string) : (av as number) - (bv as number);
    return sortDir === 'asc' ? cmp : -cmp;
  });

  // 테마 모드: 테마 미선택
  if (mode === 'theme' && !selectedThemeId) {
    return (
      <main className="panel center-panel">
        <div className="empty-state">
          <div className="empty-state-icon">📊</div>
          <div>좌측에서 테마를 선택하세요</div>
        </div>
      </main>
    );
  }

  const isScreener = mode === 'screener';
  const isWatchlist = mode === 'watchlist';
  const showExtraCols = isScreener || isWatchlist;

  const title = isScreener
    ? `필터 결과 (${totalCount}개 종목)`
    : isWatchlist
    ? `관심종목 (${stocks.length}개)`
    : `종목 리스트 (${stocks.length}개)`;

  return (
    <main className="panel center-panel">
      {selectedStockCode && (
        <div className="center-chart-area">
          <div className="chart-mode-toggle">
            <button
              className={`chart-mode-btn ${chartMode === 'candle' ? 'active' : ''}`}
              onClick={() => setChartMode('candle')}
            >
              시세
            </button>
            <button
              className={`chart-mode-btn ${chartMode === 'supply' ? 'active' : ''}`}
              onClick={() => setChartMode('supply')}
            >
              수급
            </button>
          </div>
          {chartMode === 'candle' ? (
            <CandleChart
              stockCode={selectedStockCode}
              stockName={stocks.find((s) => s.stock_code === selectedStockCode)?.stock_name}
              height={300}
            />
          ) : (
            <SupplyChart
              stockCode={selectedStockCode}
              stockName={stocks.find((s) => s.stock_code === selectedStockCode)?.stock_name}
              height={300}
            />
          )}
        </div>
      )}

      <div className="section-title">
        {title}
        {mode === 'theme' && averagePer(stocks) !== null && (
          <span className="theme-avg-per" title="이 테마 종목들의 평균 PER (적자·100 초과 제외). 참고용이며, 점수는 업종 평균 PER로 계산합니다.">테마 평균 PER {averagePer(stocks)!.toFixed(1)}</span>
        )}
        {intradayTag && (
          <span className="intraday-tag" title="가격·등락률·PER·PBR·배당은 장중 값(약 10~30초 지연). 점수와 필터는 종가 기준입니다.">
            ● {intradayTag}
          </span>
        )}
      </div>

      {/* 편집 모드: 종목 추가 검색 */}
      {editMode && mode === 'theme' && selectedThemeId && (
        <div className="stock-search-add" style={{ padding: '8px 16px 12px', position: 'relative' }}>
          <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-accent)', marginBottom: '6px' }}>
            종목 편집 — 검색해서 추가하거나, 우측 ✕ 버튼으로 제거
          </div>
          <input
            type="text"
            className="stock-search-add-input"
            placeholder="종목명 또는 코드 검색 (2글자 이상)"
            value={stockSearch}
            onChange={(e) => setStockSearch(e.target.value)}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 200)}
          />
          {searchFocused && searchResults.length > 0 && (
            <div className="search-dropdown">
              {searchResults.map((r) => {
                const alreadyAdded = stocks.some((s) => s.stock_code === r.stock_code);
                return (
                  <div
                    key={r.stock_code}
                    className={`search-result-item ${alreadyAdded ? 'disabled' : ''}`}
                    onClick={() => !alreadyAdded && handleAddStock(r.stock_code)}
                    style={alreadyAdded ? { opacity: 0.4, cursor: 'default' } : {}}
                  >
                    <span className="search-result-name">{r.stock_name}</span>
                    <span className="search-result-code">{r.stock_code}</span>
                    <span className="search-result-market">{alreadyAdded ? '✓ 추가됨' : r.market}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div className="empty-state">
          <div className="empty-state-icon">⏳</div>
          <div>분석 중...</div>
        </div>
      ) : stocks.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">{isWatchlist ? '⭐' : '📭'}</div>
          <div>
            {isWatchlist
              ? '관심종목이 없습니다'
              : isScreener
              ? '조건에 맞는 종목이 없습니다'
              : '매핑된 종목이 없습니다'}
          </div>
          {isWatchlist && <div style={{ fontSize: '12px', marginTop: '4px' }}>종목 상세에서 관심종목을 추가해 보세요</div>}
          {isScreener && <div style={{ fontSize: '12px', marginTop: '4px' }}>필터 조건을 완화해 보세요</div>}
        </div>
      ) : (
        <div className="stock-table">
          {/* 테이블 헤더 */}
          <div className="stock-table-header">
            <SortHeader label="종목명" sortKey="stock_name" current={sortKey} dir={sortDir} onClick={handleSort} className="col-name" />
            <SortHeader label="점수" sortKey="total_score" current={sortKey} dir={sortDir} onClick={handleSort} className="col-score" />
            <SortHeader label="PER" sortKey="per" current={sortKey} dir={sortDir} onClick={handleSort} className="col-metric" />
            <SortHeader label="PBR" sortKey="pbr" current={sortKey} dir={sortDir} onClick={handleSort} className="col-metric" />
            <SortHeader label="ROE" sortKey="roe" current={sortKey} dir={sortDir} onClick={handleSort} className="col-metric" />
            {showExtraCols && (
              <>
                <SortHeader label="부채" sortKey="debt_ratio" current={sortKey} dir={sortDir} onClick={handleSort} className="col-metric" />
                <SortHeader label="배당" sortKey="div_yield" current={sortKey} dir={sortDir} onClick={handleSort} className="col-metric" />
              </>
            )}
            <SortHeader label={intradayTag ? '현재가 ●' : '현재가'} sortKey="close" current={sortKey} dir={sortDir} onClick={handleSort} className={`col-price${intradayTag ? ' col-intraday' : ''}`} />
            <SortHeader label="등락률" sortKey="change_pct" current={sortKey} dir={sortDir} onClick={handleSort} className="col-change" />
          </div>

          {/* 테이블 바디 */}
          {sorted.map((stock) => (
            <div
              key={stock.stock_code}
              className={`stock-table-row ${selectedStockCode === stock.stock_code ? 'selected' : ''}`}
              onClick={() => onStockSelect(stock.stock_code)}
            >
              <div className="col-name">
                <span className="stock-name">{stock.stock_name}</span>
                <span className="stock-code">{stock.stock_code}</span>
              </div>
              <div className="col-score">
                <span className={`score-value ${getScoreClass(stock.total_score)}`}>
                  {stock.total_score > 0 ? stock.total_score.toFixed(1) : '-'}
                </span>
              </div>
              <div className="col-metric">{stock.per === 0 ? <span className="per-loss">적자</span> : formatMetric(stock.per)}<EpsBasisBadge basis={stock.eps_basis} /></div>
              <div className="col-metric">{formatMetric(stock.pbr)}</div>
              <div className="col-metric">{stock.roe !== null ? `${stock.roe}%` : '-'}</div>
              {showExtraCols && (
                <>
                  <div className="col-metric">{stock.debt_ratio !== null ? `${stock.debt_ratio}%` : '-'}</div>
                  <div className="col-metric">{stock.div_yield !== null ? `${stock.div_yield}%` : '-'}</div>
                </>
              )}
              <div className="col-price">
                {stock.close > 0 ? stock.close.toLocaleString() : '-'}
              </div>
              <div className={`col-change ${stock.change_pct >= 0 ? 'change-up' : 'change-down'}`}>
                {stock.close > 0
                  ? `${stock.change_pct >= 0 ? '+' : ''}${stock.change_pct.toFixed(2)}%`
                  : '-'}
              </div>
              {editMode && mode === 'theme' && (
                <button
                  className="theme-edit-icon-btn theme-delete-btn"
                  style={{ marginLeft: '8px', flexShrink: 0 }}
                  onClick={(e) => { e.stopPropagation(); handleRemoveStock(stock.stock_code); }}
                  title="테마에서 제거"
                >
                  ✕
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </main>
  );
}

// ── 정렬 헤더 컴포넌트 ──

function SortHeader({
  label, sortKey, current, dir, onClick, className,
}: {
  label: string;
  sortKey: SortKey;
  current: SortKey;
  dir: SortDir;
  onClick: (key: SortKey) => void;
  className: string;
}) {
  const isActive = current === sortKey;
  return (
    <div
      className={`${className} sort-header ${isActive ? 'sort-active' : ''}`}
      onClick={() => onClick(sortKey)}
    >
      {label}
      {isActive && <span className="sort-arrow">{dir === 'asc' ? ' ▲' : ' ▼'}</span>}
    </div>
  );
}

// ── 유틸리티 ──

function formatMetric(val: number | null): string {
  if (val === null || val === undefined) return '-';
  return val.toFixed(2);
}

function getScoreClass(score: number): string {
  if (score >= 70) return 'score-high';
  if (score >= 40) return 'score-medium';
  return 'score-low';
}
