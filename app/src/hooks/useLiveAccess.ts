import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../components/auth/AuthProvider';

/**
 * 실시간 탭·장중 시세 이용 가능 여부 (사내 허용 회원 — DB live_members / is_live_member()).
 * 데이터 자체는 DB 보안정책이 막고, 이 훅은 화면에서 탭을 숨기는 용도.
 */
export function useLiveAccess() {
  return useLiveAccessState().allowed;
}

/** checked = 허용 여부를 확인했는지. 첫 화면을 정할 때 확인 전에 다른 화면이 잠깐 보이는 것을 막는다 */
export function useLiveAccessState() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [state, setState] = useState<{ id: string | null; allowed: boolean }>({ id: null, allowed: false });
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    const slow = setTimeout(() => { if (alive) setState((s) => (s.id === userId ? s : { id: userId, allowed: false })); }, 4000);
    supabase.rpc('is_live_member').then(({ data, error }) => {
      if (alive) setState({ id: userId, allowed: !error && data === true });
    });
    return () => { alive = false; clearTimeout(slow); };
  }, [userId]);
  const checked = userId !== null && state.id === userId;
  return { allowed: checked && state.allowed, checked };
}
