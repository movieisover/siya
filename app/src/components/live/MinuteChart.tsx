import { useEffect, useRef } from 'react';
import { createChart, CandlestickSeries, HistogramSeries, ColorType, type IChartApi, type ISeriesApi, type IPriceLine, type UTCTimestamp } from 'lightweight-charts';
import type { MinuteBar } from '../../hooks/useMinuteBars';
import { kstDate } from '../../lib/kst';

/** 차트에 덧입힐 최신 체결가 (실시간 탭 = 1초, 그 외 = 10초 간격) */
export interface LastQuote { price: number | null; change?: number | null; exec_time?: string | null; updated_at: string }

interface Props { stockCode: string; bars: MinuteBar[]; loaded?: boolean; quote?: LastQuote; height?: number }

// lightweight-charts 는 UTC 로 표시하므로 9시간을 더해 한국시간으로 보이게 한다
const KST = 9 * 3600;
const toTime = (iso: string) => (Math.floor(Date.parse(iso) / 60_000) * 60 + KST) as UTCTimestamp;
const UP = '#ef4444', DOWN = '#3b82f6';

/** 체결 시각이 속한 분 (정규장 09:00~15:30 밖이면 null) */
function quoteMinute(q: LastQuote): UTCTimestamp | null {
  const day = Date.parse(`${kstDate(q.updated_at)}T00:00:00Z`) / 1000;
  const sec = q.exec_time && /^\d{6}$/.test(q.exec_time)
    ? +q.exec_time.slice(0, 2) * 3600 + +q.exec_time.slice(2, 4) * 60
    : Math.floor(Date.parse(q.updated_at) / 60_000) * 60 + KST - day;
  if (sec < 9 * 3600 || sec > 15.5 * 3600) return null;
  return (day + sec) as UTCTimestamp;
}

export default function MinuteChart({ stockCode, bars, loaded = true, quote, height = 280 }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const candle = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volume = useRef<ISeriesApi<'Histogram'> | null>(null);
  const base = useRef<IPriceLine | null>(null);
  const last = useRef<{ time: number; open: number; high: number; low: number; close: number } | null>(null);
  const fitted = useRef('');

  useEffect(() => {
    if (!boxRef.current) return;
    const c = createChart(boxRef.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: '#1a1d27' }, textColor: '#8b8fa3', fontSize: 11, attributionLogo: false },
      grid: { vertLines: { color: '#2a2e3a' }, horzLines: { color: '#2a2e3a' } },
      crosshair: { mode: 0 },
      rightPriceScale: { borderColor: '#2a2e3a' },
      timeScale: { borderColor: '#2a2e3a', timeVisible: true, secondsVisible: false, rightOffset: 4 },
      localization: { priceFormatter: (p: number) => Math.round(p).toLocaleString('ko-KR') },
    });
    candle.current = c.addSeries(CandlestickSeries, { upColor: UP, downColor: DOWN, borderUpColor: UP, borderDownColor: DOWN, wickUpColor: UP, wickDownColor: DOWN });
    volume.current = c.addSeries(HistogramSeries, { priceFormat: { type: 'volume' }, priceScaleId: 'volume', lastValueVisible: false, priceLineVisible: false });
    c.priceScale('volume').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    chart.current = c;
    return () => { c.remove(); chart.current = null; candle.current = null; volume.current = null; base.current = null; fitted.current = ''; };
  }, []);

  // 서버가 저장한 봉
  useEffect(() => {
    if (!candle.current || !volume.current) return;
    const rows = bars.map((b) => ({ time: toTime(b.minute), open: b.open, high: b.high, low: b.low, close: b.close }));
    const prev = last.current;
    const tail = rows[rows.length - 1];
    // 화면이 체결로 앞서 만든 봉은 지우지 않는다
    if (prev && tail && prev.time > tail.time && kstDate((prev.time - KST) * 1000) === kstDate((tail.time - KST) * 1000) && fitted.current === stockCode) {
      rows.push({ ...prev, time: prev.time as UTCTimestamp });
    }
    candle.current.setData(rows);
    volume.current.setData(bars.map((b) => ({ time: toTime(b.minute), value: b.volume, color: b.close >= b.open ? 'rgba(239,68,68,0.35)' : 'rgba(59,130,246,0.35)' })));
    last.current = rows[rows.length - 1] ?? null;
    if (rows.length && fitted.current !== stockCode) {
      chart.current?.timeScale().fitContent();
      fitted.current = stockCode;
    }
  }, [bars, stockCode]);

  // 방금 들어온 체결 → 마지막 봉을 바로 움직인다
  useEffect(() => {
    if (!candle.current || !quote?.price || !last.current || fitted.current !== stockCode) return;
    const t = quoteMinute(quote);
    const b = last.current;
    if (t === null || t < b.time) return;
    const p = quote.price;
    const next = t === b.time
      ? { ...b, high: Math.max(b.high, p), low: Math.min(b.low, p), close: p }
      : { time: t as number, open: p, high: p, low: p, close: p };
    last.current = next;
    candle.current.update({ ...next, time: next.time as UTCTimestamp });
  }, [quote?.price, quote?.exec_time, quote?.updated_at, stockCode, quote, bars]);

  // 전일 종가 기준선
  const prevClose = quote?.price != null && quote.change != null ? quote.price - quote.change : null;
  useEffect(() => {
    if (!candle.current) return;
    if (base.current) { candle.current.removePriceLine(base.current); base.current = null; }
    if (prevClose) base.current = candle.current.createPriceLine({ price: prevClose, color: '#8b8fa3', lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: '전일' });
  }, [prevClose]);

  return (
    <div className="minute-chart" style={{ height }}>
      <div ref={boxRef} className="minute-chart-box" />
      {bars.length === 0 && (
        <div className="minute-chart-empty">
          {loaded ? '1분봉이 아직 없습니다. 실시간 종목으로 등록하면 장중(09:00~15:30)에 쌓입니다.' : '불러오는 중…'}
        </div>
      )}
    </div>
  );
}
