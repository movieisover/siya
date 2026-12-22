/** 한국시간 도우미 — PC 시간대와 상관없이 항상 KST 로 표시한다 */
const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
const p2 = (n: number) => String(n).padStart(2, '0');
const shift = (t: number | string | Date) => new Date(new Date(t).getTime() + 9 * 3600_000);

/** 'YYYY-MM-DD' (KST) */
export const kstDate = (t: number | string | Date = Date.now()) => shift(t).toISOString().slice(0, 10);
/** 'HH:MM' (KST) */
export const kstTime = (t: number | string | Date) => shift(t).toISOString().slice(11, 16);
/** '2026.12.22(화) 19:47:05' */
export function kstClock(t: number | Date = Date.now()) {
  const d = shift(t);
  return `${d.getUTCFullYear()}.${p2(d.getUTCMonth() + 1)}.${p2(d.getUTCDate())}(${DAYS[d.getUTCDay()]}) ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}`;
}
