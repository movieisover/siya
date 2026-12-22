import { useState } from 'react';
import { useNews } from '../../hooks/useNews';
import { decodeEntities, newsHost, newsWhen, type NewsItem, type NewsSort } from '../../lib/news';

/** 제목 — 네이버가 붙인 <b>검색어</b> 만 굵게, 나머지는 글자로만 표시한다 */
export function NewsTitle({ title }: { title: string }) {
  return <>{title.split(/(<b>.*?<\/b>)/g).map((s, i) => (s.startsWith('<b>')
    ? <b key={i}>{decodeEntities(s.slice(3, -4))}</b>
    : <span key={i}>{decodeEntities(s)}</span>))}</>;
}

export function NewsLink({ item, className }: { item: NewsItem; className: string }) {
  if (!/^https?:\/\//.test(item.link)) return null;
  return (
    <a className={className} href={item.link} target="_blank" rel="noopener noreferrer">
      <span className="news-title"><NewsTitle title={item.title} /></span>
      <span className="news-host">{newsHost(item)}</span>
      <span className="news-when">{newsWhen(item.published)}</span>
    </a>
  );
}

/** 뉴스 목록 (제목·링크만, 누르면 원문 새 창) */
export default function NewsList({ query }: { query: string }) {
  const [sort, setSort] = useState<NewsSort>('date');
  const { items, loading, error, hasMore, more, reload } = useNews(query, sort, 30);
  return (
    <div className="news-list">
      <div className="news-head">
        <div className="dsc-seg">
          <button className={sort === 'date' ? 'active' : ''} onClick={() => setSort('date')}>최신순</button>
          <button className={sort === 'sim' ? 'active' : ''} onClick={() => setSort('sim')}>관련순</button>
        </div>
        <span className="news-credit">네이버 뉴스 검색 결과 · “{query}”</span>
        <button className="news-reload" onClick={reload} disabled={loading}>새로고침</button>
      </div>
      {error ? <div className="empty-state"><div className="empty-state-icon">📰</div><div>{error}</div></div> : (
        <>
          {items.map((it, i) => <NewsLink key={`${it.link}-${i}`} item={it} className="news-item" />)}
          {loading && <div className="empty-state"><div>불러오는 중...</div></div>}
          {!loading && items.length === 0 && <div className="empty-state"><div>검색된 뉴스가 없습니다</div></div>}
          {!loading && hasMore && <button className="dsc-all-btn news-more" onClick={more}>더 보기</button>}
        </>
      )}
    </div>
  );
}
