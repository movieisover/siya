import { useState } from 'react';
import { NEWS_TOPICS } from '../../lib/news';
import NewsList from './NewsList';

/** 뉴스 탭: 주제 단추 + 직접 검색 */
export default function NewsPage() {
  const [query, setQuery] = useState(NEWS_TOPICS[0].query);
  const [input, setInput] = useState('');
  return (
    <div className="news-page">
      <div className="news-topics">
        {NEWS_TOPICS.map((t) => (
          <button key={t.label} className={query === t.query ? 'active' : ''} onClick={() => { setQuery(t.query); setInput(''); }}>{t.label}</button>
        ))}
        <input className="disclosure-search-input" placeholder="직접 검색 후 Enter" value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && input.trim()) setQuery(input.trim()); }} />
      </div>
      <NewsList key={query} query={query} />
    </div>
  );
}
