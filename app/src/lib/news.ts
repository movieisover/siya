import { supabase } from './supabase';

/** 뉴스 탭 주제 (팀에서 바꾸려면 여기만 고친다). query = 네이버 뉴스 검색어, 띄어쓰기는 '모두 포함' */
export const NEWS_TOPICS: { label: string; query: string }[] = [
  { label: '증시', query: '코스피' },
  { label: '금리', query: '기준금리' },
  { label: '환율', query: '원달러 환율' },
  { label: '반도체', query: '반도체' },
  { label: '수출', query: '수출' },
  { label: '미국 증시', query: '뉴욕증시' },
  { label: '국제유가', query: '국제유가' },
];

export interface NewsItem { title: string; link: string; original: string; published: string }
export type NewsSort = 'date' | 'sim';

const MESSAGES: Record<string, string> = {
  not_configured: '뉴스 연결을 준비 중입니다.',
  limit: '오늘 뉴스 조회 한도를 모두 썼습니다. 내일 다시 열립니다.',
  login_required: '다시 로그인해 주세요.',
};

/** 부를 때마다 새로 조회한다 — 네이버 약관상 결과를 저장·재정렬·병합하지 않는다 */
export async function searchNews(query: string, sort: NewsSort, display: number, start = 1) {
  const { data, error } = await supabase.functions.invoke('news', { body: { query, sort, display, start } });
  if (error) {
    let code = '';
    try { code = (await (error as { context?: Response }).context?.json())?.error ?? ''; } catch { /* 본문 없음 */ }
    throw new Error(MESSAGES[code] ?? '뉴스를 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
  }
  return data as { provider: string; total: number; items: NewsItem[] };
}

/** 기사 주소의 도메인 (언론사 이름은 API 가 주지 않는다) */
export function newsHost(item: NewsItem) {
  try { return new URL(item.original || item.link).hostname.replace(/^(www|m|news)\./, ''); } catch { return ''; }
}

/** 방금 · n분 전 · n시간 전 · MM.DD */
export function newsWhen(published: string, now = Date.now()) {
  const t = Date.parse(published);
  if (Number.isNaN(t)) return '';
  const m = Math.floor((now - t) / 60_000);
  if (m < 1) return '방금';
  if (m < 60) return `${m}분 전`;
  if (m < 1440) return `${Math.floor(m / 60)}시간 전`;
  const d = new Date(t + 9 * 3600_000);
  return `${String(d.getUTCMonth() + 1).padStart(2, '0')}.${String(d.getUTCDate()).padStart(2, '0')}`;
}

/** 네이버 제목의 HTML 기호를 글자로 (강조 태그 <b> 는 화면에서 굵게 표시) */
export function decodeEntities(s: string) {
  return s.replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
}
