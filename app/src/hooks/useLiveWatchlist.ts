import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../components/auth/AuthProvider';

/** 실시간 대시보드에 띄울 내 종목 (사용자별, 최대 39개 — DB 트리거로도 막음) */
export const LIVE_MAX = 39;

export interface LiveWatchItem {
  stock_code: string;
  stock_name: string;
  market: string;
  sort_order: number;
}

export function useLiveWatchlist() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [items, setItems] = useState<LiveWatchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    const { data, error } = await supabase
      .from('live_watchlist')
      .select('stock_code, sort_order, added_at, stocks(stock_name, market)')
      .eq('user_id', userId)
      .order('sort_order')
      .order('added_at');
    if (error) setError(error.message);
    else {
      setItems(
        (data || []).map((r: any) => ({
          stock_code: r.stock_code,
          stock_name: r.stocks?.stock_name ?? r.stock_code,
          market: r.stocks?.market ?? '',
          sort_order: r.sort_order,
        })),
      );
      setError(null);
    }
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  const add = useCallback(
    async (code: string) => {
      if (!userId) return false;
      if (items.some((i) => i.stock_code === code)) return true;
      if (items.length >= LIVE_MAX) {
        setError(`실시간 종목은 최대 ${LIVE_MAX}개까지 등록할 수 있습니다`);
        return false;
      }
      const sort = items.length ? Math.max(...items.map((i) => i.sort_order)) + 1 : 0;
      const { error } = await supabase.from('live_watchlist').insert({ user_id: userId, stock_code: code, sort_order: sort });
      if (error) {
        setError(error.message);
        return false;
      }
      await load();
      return true;
    },
    [userId, items, load],
  );

  const remove = useCallback(
    async (code: string) => {
      if (!userId) return;
      setItems((prev) => prev.filter((i) => i.stock_code !== code));
      const { error } = await supabase.from('live_watchlist').delete().eq('user_id', userId).eq('stock_code', code);
      if (error) {
        setError(error.message);
        load();
      }
    },
    [userId, load],
  );

  const move = useCallback(
    async (code: string, dir: -1 | 1) => {
      if (!userId) return;
      const idx = items.findIndex((i) => i.stock_code === code);
      const j = idx + dir;
      if (idx < 0 || j < 0 || j >= items.length) return;
      const next = [...items];
      [next[idx], next[j]] = [next[j], next[idx]];
      const renum = next.map((it, k) => ({ ...it, sort_order: k }));
      setItems(renum);
      await Promise.all(
        [renum[idx], renum[j]].map((it) =>
          supabase.from('live_watchlist').update({ sort_order: it.sort_order }).eq('user_id', userId).eq('stock_code', it.stock_code),
        ),
      );
    },
    [userId, items],
  );

  return { items, codes: items.map((i) => i.stock_code), loading, error, clearError: () => setError(null), add, remove, move };
}
