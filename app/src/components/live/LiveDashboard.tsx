import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '../../lib/supabase';
import { useLiveData, type LiveQuote, type RankItem, type InvestorSnap } from '../../hooks/useLiveData';
import { useLiveWatchlist, LIVE_MAX } from '../../hooks/useLiveWatchlist';
import './live.css';

/**
 * 시야 실시간 대시보드 (A안 — 사내 이용)
 * 장중 시장 지표 10종 + 내가 고른 종목(최대 39개)을 한 화면에 띄운다.
 * 데이터 흐름·단위는 src/live/live_relay.py 참고.
 */

interface Props {
  onStockSelect: (code: string, name?: string) => void;
  selectedCode: string | null;
}

// ── 표시 형식 ──────────────────────────────────────────────
const fmt = (v: number | null | undefined, d = 0) =>
  v == null || Number.isNaN(v) ? '—' : v.toLocaleString('ko-KR', { minimumFractionDigits: d, maximumFractionDigits: d });
const rate = (v: number | null | undefined) => (v == null ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(2)}%`);
const tone = (v: number | null | undefined) => (v == null || v === 0 ? 'flat' : v > 0 ? 'up' : 'down');
/** 백만원 → 억원 (투자자·프로그램 순매수) */
const eok = (mil: number | null | undefined) => (mil == null ? '—' : `${mil > 0 ? '+' : ''}${fmt(mil / 100)}억`);
/** 원 → 억원 (종목 거래대금) */
const wonEok = (won: number | null | undefined) => (won == null ? '—' : `${fmt(won / 1e8)}억`);

/** 거래량 — 모바일 두 줄 표시용 축약 (1만 주 이상은 만 단위) */
const volShort = (v: number | null | undefined) => (v == null ? '—' : v >= 10_000 ? `${fmt(v / 10_000)}만주` : `${fmt(v)}주`);

function ago(iso: string | null | undefined, now: number) {
  if (!iso) return null;
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}초 전`;
  if (s < 3600) return `${Math.floor(s / 60)}분 전`;
  return `${Math.floor(s / 3600)}시간 전`;
}

// ── 시세 셀: 값이 바뀌면 잠깐 깜빡임 ─────────────────────────
function useFlash(value: number | null | undefined) {
  const prev = useRef(value);
  const [cls, setCls] = useState('');
  useEffect(() => {
    if (prev.current != null && value != null && value !== prev.current) {
      setCls(value > prev.current ? 'flash-up' : 'flash-down');
      const t = setTimeout(() => setCls(''), 600);
      prev.current = value;
      return () => clearTimeout(t);
    }
    prev.current = value;
  }, [value]);
  return cls;
}

function QuoteRow({ name, code, q, selected, onClick }: { name: string; code: string; q?: LiveQuote; selected: boolean; onClick: () => void }) {
  const flash = useFlash(q?.price);
  const t = tone(q?.change_rate);
  const diff = q?.change == null ? '—' : `${q.change > 0 ? '▲' : q.change < 0 ? '▼' : ''}${fmt(Math.abs(q.change))}`;
  // .live-sub = 모바일 전용 둘째 줄 (현재가 아래 전일대비, 거래대금 아래 거래량). PC 는 별도 칸이 있어 숨긴다.
  return (
    <tr className={`live-row ${selected ? 'selected' : ''}`} onClick={onClick}>
      <td className="live-name">
        <span>{name}</span>
        <span className="live-code">{code}</span>
        {q?.source === 'rest' && <span className="live-badge" title="실시간 등록 한도 초과로 2~3초 간격 조회">조회</span>}
      </td>
      <td className={`num ${t} ${flash}`}>{fmt(q?.price)}<span className="live-sub">{diff}</span></td>
      <td className={`num ${t}`}>{diff}</td>
      <td className={`num ${t}`}>{rate(q?.change_rate)}</td>
      <td className="num dim">{fmt(q?.volume)}</td>
      <td className="num dim">{wonEok(q?.trade_value)}<span className="live-sub">{volShort(q?.volume)}</span></td>
    </tr>
  );
}

function RankList({ title, items, kind }: { title: string; items?: RankItem[]; kind: 'up' | 'down' }) {
  return (
    <div className="live-rank">
      <div className={`live-rank-title ${kind}`}>{title}</div>
      {!items || items.length === 0 ? (
        <div className="live-empty-sm">데이터 대기 중</div>
      ) : (
        items.map((it, i) => {
          const r = it.avg_rate ?? it.change_rate ?? null;
          return (
            <div key={`${it.code ?? it.name}-${i}`} className="live-rank-item">
              <span className="live-rank-name">
                {it.market && <span className="live-rank-mkt">{it.market}</span>}
                {it.name}
                {it.count != null && <span className="live-rank-sub">{it.up}/{it.count} 상승</span>}
              </span>
              <span className={`num ${tone(r)}`}>{rate(r)}</span>
            </div>
          );
        })
      )}
    </div>
  );
}

function FlowRow({ label, inv }: { label: string; inv?: InvestorSnap }) {
  return (
    <tr>
      <td className="live-flow-label">{label}</td>
      <td className={`num ${tone(inv?.foreign)}`}>{eok(inv?.foreign)}</td>
      <td className={`num ${tone(inv?.institution)}`}>{eok(inv?.institution)}</td>
      <td className={`num ${tone(inv?.individual)}`}>{eok(inv?.individual)}</td>
    </tr>
  );
}

// ── 종목 편집 (검색 추가 · 삭제 · 순서) ───────────────────────
function WatchEditor({ wl, onClose }: { wl: ReturnType<typeof useLiveWatchlist>; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<{ stock_code: string; stock_name: string; market: string }[]>([]);
  useEffect(() => {
    const s = q.trim();
    if (s.length < 2) { setResults([]); return; }
    const t = setTimeout(async () => {
      const { data } = await supabase.from('stocks').select('stock_code, stock_name, market')
        .or(`stock_name.ilike.%${s}%,stock_code.ilike.%${s}%`).eq('is_active', true).order('stock_name').limit(20);
      setResults(data || []);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);
  const full = wl.items.length >= LIVE_MAX;

  // body 에 직접 렌더 — iOS 는 스크롤 영역 안의 position:fixed 가 탭바에 가린다 (Tooltip 과 같은 이유)
  return createPortal(
    <div className="live-editor-backdrop" onClick={onClose}>
      <div className="live-editor" onClick={(e) => e.stopPropagation()}>
        <div className="live-editor-head">
          <strong>실시간 종목 설정</strong>
          <span className="dim">{wl.items.length} / {LIVE_MAX}</span>
          <button className="live-btn ghost" onClick={onClose}>닫기</button>
        </div>
        <input className="live-input" autoFocus placeholder={full ? `최대 ${LIVE_MAX}개 — 빼고 추가하세요` : '종목명 또는 코드 검색 (2글자 이상)'}
          value={q} onChange={(e) => setQ(e.target.value)} disabled={full} />
        {results.length > 0 && (
          <div className="live-search-results">
            {results.map((r) => {
              const has = wl.codes.includes(r.stock_code);
              return (
                <button key={r.stock_code} className="live-search-item" disabled={has || full}
                  onClick={async () => { if (await wl.add(r.stock_code)) setQ(''); }}>
                  <span>{r.stock_name}</span><span className="dim">{r.stock_code} · {r.market}</span>
                  <span className="live-add">{has ? '등록됨' : '+ 추가'}</span>
                </button>
              );
            })}
          </div>
        )}
        {wl.error && <div className="live-error" onClick={wl.clearError}>{wl.error}</div>}
        <div className="live-editor-list">
          {wl.items.length === 0 && <div className="live-empty-sm">아직 등록한 종목이 없습니다.</div>}
          {wl.items.map((it, i) => (
            <div key={it.stock_code} className="live-editor-item">
              <span className="dim idx">{i + 1}</span>
              <span className="grow">{it.stock_name} <span className="dim">{it.stock_code}</span></span>
              <button className="live-btn ghost sm" disabled={i === 0} onClick={() => wl.move(it.stock_code, -1)}>▲</button>
              <button className="live-btn ghost sm" disabled={i === wl.items.length - 1} onClick={() => wl.move(it.stock_code, 1)}>▼</button>
              <button className="live-btn danger sm" onClick={() => wl.remove(it.stock_code)}>삭제</button>
            </div>
          ))}
        </div>
        <p className="live-note">
          실시간 등록 한도(KIS 41건) 중 2건은 프로그램매매에 쓰여 종목은 {LIVE_MAX}개까지입니다.
          여러 사람이 고른 종목의 합이 {LIVE_MAX}개를 넘으면, 많이 고른 종목부터 실시간으로 받고 나머지는 2~3초 간격 조회로 채웁니다.
        </p>
      </div>
    </div>,
    document.body,
  );
}

// ── 본 화면 ───────────────────────────────────────────────
export default function LiveDashboard({ onStockSelect, selectedCode }: Props) {
  const wl = useLiveWatchlist();
  const { quotes, market, marketUpdated, fx, channelOk } = useLiveData(wl.codes);
  const [editing, setEditing] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const st = market.status;
  const alive = !!st && !st.stopped && now - new Date(st.heartbeat).getTime() < 90_000;
  const idx = market.indices || {};
  const fut = market.futures;
  const usd = market.usd;
  const prog = market.program || {};

  const summary = useMemo(() => {
    const rows = wl.codes.map((c) => quotes[c]).filter(Boolean) as LiveQuote[];
    const up = rows.filter((r) => (r.change_rate ?? 0) > 0).length;
    const down = rows.filter((r) => (r.change_rate ?? 0) < 0).length;
    return { up, down, total: rows.length };
  }, [quotes, wl.codes]);

  const indexCard = (code: string) => {
    const it = idx[code];
    return (
      <div className="live-card" key={code}>
        <div className="live-card-label">{it?.name ?? (code === '0001' ? '코스피' : code === '1001' ? '코스닥' : '코스피200')}</div>
        <div className={`live-card-value ${tone(it?.change_rate)}`}>{fmt(it?.value, 2)}</div>
        <div className={`live-card-sub ${tone(it?.change_rate)}`}>
          {it?.change == null ? '—' : `${it.change > 0 ? '▲' : it.change < 0 ? '▼' : ''}${fmt(Math.abs(it.change), 2)}`} {rate(it?.change_rate)}
        </div>
        {it?.up != null && <div className="live-card-foot"><span className="up">상승 {fmt(it.up)}</span> · <span className="down">하락 {fmt(it.down)}</span></div>}
      </div>
    );
  };

  return (
    <div className="live-root">
      {/* 상태 줄 */}
      <div className="live-statusbar">
        <span className={`live-dot ${alive ? 'on' : 'off'}`} />
        <strong>{alive ? '실시간 수신 중' : st?.stopped ? '장 종료 — 마지막 값 표시' : '중계 대기 (평일 08:40부터 연결)'}</strong>
        {alive && st && (
          <>
            <span className="dim">체결 지연 {st.lag_sec == null ? '—' : `${st.lag_sec.toFixed(1)}초`}</span>
            <span className="dim">실시간 {st.ws_stocks}종목{st.rest_stocks > 0 ? ` · 조회 ${st.rest_stocks}종목` : ''}</span>
            <span className="dim">마지막 체결 {ago(st.last_tick, now) ?? '—'}</span>
            {st.sweep_sec != null && <span className="dim">전 종목 {Math.round(st.sweep_sec)}초 주기</span>}
          </>
        )}
        {!channelOk && <span className="dim">· 15초 간격 갱신 모드</span>}
        <span className="live-spacer" />
        <span className="dim">사내 이용 전용 · 재배포 금지</span>
      </div>

      {/* 1행: 지수·선물·프로그램·환율·해외 */}
      <div className="live-cards">
        {indexCard('0001')}
        {indexCard('1001')}
        <div className="live-card">
          <div className="live-card-label">코스피200 선물 <span className="dim">{fut?.name?.replace('KOSPI200', '').trim()}</span></div>
          <div className={`live-card-value ${tone(fut?.change_rate)}`}>{fmt(fut?.price, 2)}</div>
          <div className={`live-card-sub ${tone(fut?.change_rate)}`}>{rate(fut?.change_rate)}</div>
          <div className="live-card-foot">계약 {fmt(fut?.volume)}건 · {fut?.trade_value == null ? '—' : `${fmt(fut.trade_value / 100)}억`}</div>
        </div>
        <div className="live-card">
          <div className="live-card-label">프로그램 비차익 순매수</div>
          <div className="live-prog">
            <span>코스피</span><span className={`num ${tone(prog['0001']?.nabt_net)}`}>{eok(prog['0001']?.nabt_net)}</span>
            <span>코스닥</span><span className={`num ${tone(prog['1001']?.nabt_net)}`}>{eok(prog['1001']?.nabt_net)}</span>
          </div>
          <div className="live-card-foot">차익 포함 전체: {eok(prog['0001']?.total_net)} / {eok(prog['1001']?.total_net)}</div>
        </div>
        {usd?.price != null ? (
          <div className="live-card" title="KRX 미국달러선물 최근월물. 현물환율과 스왑포인트만큼(수 원) 차이가 날 수 있습니다">
            <div className="live-card-label">원/달러 <span className="live-badge">달러선물</span></div>
            <div className={`live-card-value ${tone(usd.change_rate)}`}>{fmt(usd.price, 2)}</div>
            <div className={`live-card-sub ${tone(usd.change_rate)}`}>
              {usd.change == null ? '—' : `${usd.change > 0 ? '▲' : usd.change < 0 ? '▼' : ''}${fmt(Math.abs(usd.change), 2)}`} {rate(usd.change_rate)}
            </div>
            <div className="live-card-foot">근월물 5초 · 매매기준율 {fx ? `${fmt(fx.rate, 2)}(${fx.date.slice(5)})` : '—'}</div>
          </div>
        ) : (
          <div className="live-card">
            <div className="live-card-label">원/달러 <span className="live-badge">일간</span></div>
            <div className="live-card-value">{fx ? fmt(fx.rate, 2) : '—'}</div>
            <div className="live-card-foot">{fx ? `${fx.date} 매매기준율` : '환율 데이터 없음'}</div>
          </div>
        )}
        <div className="live-card muted" title="해외 선물 시세료(월 약 60만 원) 결정 후 연결">
          <div className="live-card-label">나스닥100 · WTI · 미 국채 10년</div>
          <div className="live-card-value dim">미연결</div>
          <div className="live-card-foot">시세료 결정 후 연결 예정</div>
        </div>
      </div>

      <div className="live-main">
        {/* 내 종목 */}
        <section className="live-panel live-quotes">
          <div className="live-panel-head">
            <h3>내 실시간 종목</h3>
            <span className="dim">{wl.items.length}/{LIVE_MAX}</span>
            {summary.total > 0 && <span className="dim"><span className="up">상승 {summary.up}</span> · <span className="down">하락 {summary.down}</span></span>}
            <span className="live-spacer" />
            <button className="live-btn" onClick={() => setEditing(true)}>종목 설정</button>
          </div>
          {wl.items.length === 0 ? (
            <div className="live-empty">
              <p>실시간으로 볼 종목을 골라 주세요 (최대 {LIVE_MAX}개).</p>
              <button className="live-btn" onClick={() => setEditing(true)}>종목 추가</button>
            </div>
          ) : (
            <div className="live-table-wrap">
              <table className="live-table">
                <thead>
                  <tr><th>종목</th><th>현재가<span className="live-sub">전일대비</span></th><th>전일대비</th><th>등락률</th><th>거래량</th><th>거래대금<span className="live-sub">거래량</span></th></tr>
                </thead>
                <tbody>
                  {wl.items.map((it) => (
                    <QuoteRow key={it.stock_code} name={it.stock_name} code={it.stock_code} q={quotes[it.stock_code]}
                      selected={selectedCode === it.stock_code} onClick={() => onStockSelect(it.stock_code, it.stock_name)} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* 오른쪽: 수급 · 강약 */}
        <aside className="live-side">
          <section className="live-panel">
            <div className="live-panel-head"><h3>투자자별 순매수</h3><span className="dim">{ago(marketUpdated.investors, now) ?? ''}</span></div>
            <table className="live-flow">
              <thead><tr><th /><th>외국인</th><th>기관</th><th>개인</th></tr></thead>
              <tbody>
                <FlowRow label="코스피" inv={market.investors?.kospi} />
                <FlowRow label="코스닥" inv={market.investors?.kosdaq} />
                <FlowRow label="선물" inv={market.investors?.futures} />
              </tbody>
            </table>
          </section>
          <section className="live-panel">
            <div className="live-panel-head"><h3>시야 테마 강약</h3><span className="dim">1분 갱신</span></div>
            <div className="live-ranks">
              <RankList title="강세 테마" items={market.themes?.strong} kind="up" />
              <RankList title="약세 테마" items={market.themes?.weak} kind="down" />
            </div>
          </section>
          <section className="live-panel">
            <div className="live-panel-head"><h3>업종 강약</h3><span className="dim">1분 갱신</span></div>
            <div className="live-ranks">
              <RankList title="강세 업종" items={market.sectors?.strong} kind="up" />
              <RankList title="약세 업종" items={market.sectors?.weak} kind="down" />
            </div>
          </section>
          <section className="live-panel">
            <div className="live-panel-head"><h3>등락률 상·하위 종목</h3><span className="dim">거래량 10만주↑</span></div>
            <div className="live-ranks">
              <RankList title="상승 상위" items={market.movers?.up?.slice(0, 5)} kind="up" />
              <RankList title="하락 상위" items={market.movers?.down?.slice(0, 5)} kind="down" />
            </div>
          </section>
        </aside>
      </div>

      {editing && <WatchEditor wl={wl} onClose={() => setEditing(false)} />}
    </div>
  );
}
