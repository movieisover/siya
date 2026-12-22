import { useState, useCallback, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { isMajorDisclosure } from '../lib/disclosure';
import { kstDate, kstTime } from '../lib/kst';

export interface Disclosure {
  id: number;
  rcept_no: string;
  corp_code: string | null;
  stock_code: string | null;
  corp_name: string;
  report_name: string;
  rcept_date: string;
  report_type: string | null;
  flr_name: string | null;
  dart_url: string | null;
  collected_at: string;      // 시야가 처음 확인한 시각 (DART 목록에는 접수 시각이 없다)
}

/** 접수 당일 확인한 공시는 시각(HH:MM), 아니면 날짜(MM.DD) */
export function disclosureWhen(d: Disclosure) {
  return kstDate(d.collected_at) === d.rcept_date ? kstTime(d.collected_at) : d.rcept_date.slice(5).replace('-', '.');
}

export function useDisclosures() {
  const [disclosures, setDisclosures] = useState<Disclosure[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reqRef = useRef(0);

  /** quiet = 화면을 비우지 않고 뒤에서 갱신 */
  const fetchDisclosures = useCallback(async (date: string, searchQuery?: string, quiet = false) => {
    const req = ++reqRef.current;
    if (!quiet) setLoading(true);
    setError(null);
    try {
      const all: Disclosure[] = [];
      const s = (searchQuery ?? '').trim().replace(/[,()%]/g, ' ').trim();
      for (let off = 0; off < 3000; off += 1000) {       // 하루 1,000건이 넘는 날이 있다
        let query = supabase.from('disclosures').select('*').eq('rcept_date', date)
          .order('collected_at', { ascending: false }).order('id', { ascending: false });
        if (s) query = query.or(`corp_name.ilike.%${s}%,report_name.ilike.%${s}%`);
        const { data, error: e } = await query.range(off, off + 999);
        if (e) throw new Error(e.message);
        all.push(...((data || []) as Disclosure[]));
        if (!data || data.length < 1000) break;
      }
      if (req === reqRef.current) setDisclosures(all);
    } catch (err) {
      if (req === reqRef.current && !quiet) {
        setError(err instanceof Error ? err.message : '공시 조회 오류');
        setDisclosures([]);
      }
    } finally {
      if (req === reqRef.current) setLoading(false);
    }
  }, []);

  return { disclosures, loading, error, fetchDisclosures };
}

/** 최신 주요 공시 n건 (상장사만) — 실시간 화면 카드용, 30초마다 갱신 */
export function useLatestDisclosures(n = 4) {
  const [items, setItems] = useState<Disclosure[]>([]);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const { data } = await supabase.from('disclosures').select('*')
        .gte('rcept_date', kstDate(Date.now() - 7 * 86400_000))
        .order('rcept_date', { ascending: false }).order('collected_at', { ascending: false }).order('id', { ascending: false })
        .limit(300);
      if (alive && data) setItems((data as Disclosure[]).filter((d) => d.stock_code && isMajorDisclosure(d.report_name)).slice(0, n));
    };
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, 30_000);
    const onVisible = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { alive = false; clearInterval(t); document.removeEventListener('visibilitychange', onVisible); };
  }, [n]);
  return items;
}
