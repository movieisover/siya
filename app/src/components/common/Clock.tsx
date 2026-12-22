import { useEffect, useState } from 'react';
import { kstClock } from '../../lib/kst';

/** 헤더 시계 — 2026.12.22(화) 19:47:05, 한국시간 고정 */
export default function Clock() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {                      // 초가 바뀌는 순간에 맞춘다
      setNow(Date.now());
      t = setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
    };
    tick();
    return () => clearTimeout(t);
  }, []);
  return <span className="header-clock" title="한국시간">{kstClock(now)}</span>;
}
