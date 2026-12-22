import { useState, useEffect, useMemo } from 'react';
import { useDisclosures, disclosureWhen, type Disclosure } from '../../hooks/useDisclosures';
import { isMajorDisclosure } from '../../lib/disclosure';
import { kstDate } from '../../lib/kst';
import DisclosureLayer from '../common/DisclosureLayer';

interface Props {
  /** 공시 메인 탭: 한 줄에 시각·종목·제목·제출인을 펼쳐 보여 준다 */
  wide?: boolean;
  onStockSelect?: (code: string) => void;
}

export default function DisclosureTab({ wide = false, onStockSelect }: Props) {
  const { disclosures, loading, error, fetchDisclosures } = useDisclosures();
  const [selectedDate, setSelectedDate] = useState(() => kstDate());      // 한국시간 오늘 (UTC 로 하면 09시 전에 어제가 열린다)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [majorOnly, setMajorOnly] = useState(true);
  const [open, setOpen] = useState<Disclosure | null>(null);

  useEffect(() => {
    fetchDisclosures(selectedDate, searchQuery);
    const t = setInterval(() => {
      if (selectedDate === kstDate() && !document.hidden) fetchDisclosures(selectedDate, searchQuery, true);
    }, 60_000);
    return () => clearInterval(t);
  }, [selectedDate, searchQuery, fetchDisclosures]);

  const shown = useMemo(
    () => (majorOnly ? disclosures.filter((d) => isMajorDisclosure(d.report_name)) : disclosures),
    [disclosures, majorOnly],
  );
  const clearSearch = () => { setSearchInput(''); setSearchQuery(''); };

  return (
    <div className={`disclosure-tab ${wide ? 'wide' : ''}`}>
      <div className="disclosure-controls">
        <div className="disclosure-filter-row">
          <div className="dsc-seg">
            <button className={majorOnly ? 'active' : ''} onClick={() => setMajorOnly(true)}>주요 공시만</button>
            <button className={majorOnly ? '' : 'active'} onClick={() => setMajorOnly(false)}>전체</button>
          </div>
          <input
            type="date"
            className="disclosure-date-input"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            max={kstDate()}
          />
        </div>
        <div className="disclosure-search-row">
          <input
            className="disclosure-search-input"
            placeholder="기업명 또는 공시제목 검색 후 Enter"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') setSearchQuery(searchInput); }}
          />
          {searchInput && <button className="disclosure-clear-btn" onClick={clearSearch}>✕</button>}
        </div>
      </div>

      <div className="disclosure-list">
        {loading && (
          <div className="empty-state">
            <div className="empty-state-icon">⏳</div>
            <div>공시 조회 중...</div>
          </div>
        )}

        {error && <div className="ai-error">{error}</div>}

        {!loading && !error && shown.length === 0 && (
          <div className="empty-state">
            <div className="empty-state-icon">📄</div>
            <div>{selectedDate} {majorOnly && disclosures.length > 0 ? '주요 공시가' : '공시가'} 없습니다</div>
            {searchQuery && <div style={{ fontSize: '0.8rem', marginTop: 4 }}>검색어: "{searchQuery}"</div>}
            {majorOnly && disclosures.length > 0 && (
              <button className="dsc-all-btn" onClick={() => setMajorOnly(false)}>전체 {disclosures.length}건 보기</button>
            )}
          </div>
        )}

        {!loading && shown.length > 0 && (
          <>
            <div className="disclosure-count">
              {majorOnly ? `주요 ${shown.length}건 / 전체 ${disclosures.length}건` : `총 ${shown.length}건`}
              {searchQuery && <span> (검색: "{searchQuery}")</span>}
            </div>
            {shown.map((d) => (
              <div key={d.rcept_no} className="disclosure-item" onClick={() => setOpen(d)}>
                <span className="disclosure-when" title="시야가 처음 확인한 시각">{disclosureWhen(d)}</span>
                <div className="disclosure-corp">
                  {onStockSelect && d.stock_code ? (
                    <button className="disclosure-corp-btn" title="종목 상세 보기"
                      onClick={(e) => { e.stopPropagation(); onStockSelect(d.stock_code!); }}>{d.corp_name}</button>
                  ) : d.corp_name}
                </div>
                <div className="disclosure-title">{d.report_name}</div>
                {d.flr_name && <div className="disclosure-submitter">{d.flr_name}</div>}
              </div>
            ))}
          </>
        )}
      </div>
      {open && <DisclosureLayer disclosure={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
