import { useCallback, useEffect, useRef, useState } from 'react';
import { searchNews, type NewsItem, type NewsSort } from '../lib/news';

/** 뉴스 검색. refreshMs 를 주면 화면이 보일 때만 그 간격으로 첫 쪽을 다시 조회한다 */
export function useNews(query: string | null, sort: NewsSort, display: number, refreshMs = 0) {
  const [items, setItems] = useState<NewsItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const req = useRef(0);

  const load = useCallback(async (start = 1, quiet = false) => {
    if (!query) return;
    const id = ++req.current;
    if (!quiet) setLoading(true);
    try {
      const r = await searchNews(query, sort, display, start);
      if (id !== req.current) return;
      setItems((prev) => (start === 1 ? r.items : [...prev, ...r.items]));
      setTotal(r.total);
      setError(null);
    } catch (e) {
      if (id === req.current && !quiet) setError(e instanceof Error ? e.message : '뉴스 조회 오류');
    } finally {
      if (id === req.current) setLoading(false);
    }
  }, [query, sort, display]);

  useEffect(() => {
    setItems([]);
    setTotal(0);
    setError(null);
    load();
    const t = refreshMs ? setInterval(() => { if (!document.hidden) load(1, true); }, refreshMs) : undefined;
    return () => { req.current++; clearInterval(t); };
  }, [load, refreshMs]);

  const more = () => load(items.length + 1);
  return { items, loading, error, hasMore: items.length > 0 && items.length < Math.min(total, 1000 - display), more, reload: () => load() };
}
