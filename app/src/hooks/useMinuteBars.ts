import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { kstDate } from '../lib/kst';

export interface MinuteBar { minute: string; open: number; high: number; low: number; close: number; volume: number }

/** 1분봉 — 서버가 15초마다 저장. 실시간 탭에 등록된 종목만, 가장 최근 거래일 하루치 (허용 회원만 — DB 가 막음) */
export function useMinuteBars(code: string | null) {
  const [bars, setBars] = useState<MinuteBar[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    setBars([]);
    setLoaded(false);
    if (!code) return;
    let alive = true;
    const load = async () => {
      const { data } = await supabase.from('live_minutes').select('minute, open, high, low, close, volume')
        .eq('stock_code', code).order('minute', { ascending: false }).limit(420);
      if (!alive) return;
      if (data) {
        const rows = (data as MinuteBar[]).reverse();
        const day = rows.length ? kstDate(rows[rows.length - 1].minute) : '';
        setBars(rows.filter((r) => kstDate(r.minute) === day)
          .map((r) => ({ minute: r.minute, open: +r.open, high: +r.high, low: +r.low, close: +r.close, volume: +r.volume || 0 })));
      }
      setLoaded(true);
    };
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, 15_000);
    return () => { alive = false; clearInterval(t); };
  }, [code]);
  return { bars, loaded };
}
