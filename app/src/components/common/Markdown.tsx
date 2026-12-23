import type { ReactNode } from 'react';

/**
 * 시야 AI 답변용 간단 마크다운 표시 — 제목·굵게·목록·표·구분선·인용·코드·링크.
 * HTML 을 만들지 않고 React 요소로만 그려서 답변에 태그가 섞여도 실행되지 않는다.
 */
const INLINE = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const key = m.index;
    if (m[1] !== undefined) out.push(<strong key={key}>{inline(m[1])}</strong>);
    else if (m[2] !== undefined) out.push(<code key={key}>{m[2]}</code>);
    else out.push(<a key={key} href={m[4]} target="_blank" rel="noopener noreferrer">{m[3]}</a>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*$/;
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const ITEM = /^(\s*)([-*•]|\d+[.)])\s+(.*)$/;
const QUOTE = /^\s*>\s?(.*)$/;
const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
const isTable = (lines: string[], i: number) =>
  lines[i].includes('|') && i + 1 < lines.length && lines[i + 1].includes('|') && TABLE_SEP.test(lines[i + 1]);

export default function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const out: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const key = i;
    const h = line.match(HEADING);

    if (!line.trim()) {
      i++;
    } else if (h) {
      out.push(<div key={key} className={`md-h md-h${Math.min(h[1].length, 4)}`} role="heading" aria-level={h[1].length}>{inline(h[2])}</div>);
      i++;
    } else if (RULE.test(line)) {
      out.push(<hr key={key} className="md-hr" />);
      i++;
    } else if (isTable(lines, i)) {
      const head = cells(line);
      const rows: string[][] = [];
      for (i += 2; i < lines.length && lines[i].includes('|') && lines[i].trim(); i++) rows.push(cells(lines[i]));
      out.push(
        <div key={key} className="md-table-wrap">
          <table className="md-table">
            <thead><tr>{head.map((c, k) => <th key={k}>{inline(c)}</th>)}</tr></thead>
            <tbody>{rows.map((r, j) => <tr key={j}>{head.map((_, k) => <td key={k}>{inline(r[k] ?? '')}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
    } else if (ITEM.test(line)) {
      const items: ReactNode[] = [];
      for (let m; i < lines.length && (m = lines[i].match(ITEM)) && !RULE.test(lines[i]); i++) {
        const mark = /\d/.test(m[2]) ? m[2] : '•';
        items.push(
          <div key={i} className="md-li" style={{ marginLeft: Math.min(Math.floor(m[1].length / 2), 3) * 14 }}>
            <span className="md-mark">{mark}</span><span>{inline(m[3])}</span>
          </div>,
        );
      }
      out.push(<div key={key} className="md-list">{items}</div>);
    } else if (QUOTE.test(line)) {
      const q: string[] = [];
      for (let m; i < lines.length && (m = lines[i].match(QUOTE)); i++) q.push(m[1]);
      out.push(<blockquote key={key} className="md-quote">{q.map((s, k) => <div key={k}>{inline(s)}</div>)}</blockquote>);
    } else {
      const p: string[] = [line];
      for (i++; i < lines.length && lines[i].trim() && !HEADING.test(lines[i]) && !RULE.test(lines[i])
        && !ITEM.test(lines[i]) && !QUOTE.test(lines[i]) && !isTable(lines, i); i++) p.push(lines[i]);
      out.push(<p key={key} className="ai-para">{p.map((s, k) => <span key={k}>{k > 0 && <br />}{inline(s)}</span>)}</p>);
    }
  }
  return <>{out}</>;
}
