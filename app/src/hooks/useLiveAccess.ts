import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../components/auth/AuthProvider';

/**
 * 실시간 탭·장중 시세 이용 가능 여부 (사내 허용 회원 — DB live_members / is_live_member()).
 * 데이터 자체는 DB 보안정책이 막고, 이 훅은 화면에서 탭을 숨기는 용도.
 */
export function useLiveAccess() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    if (!userId) { setAllowed(false); return; }
    let alive = true;
    supabase.rpc('is_live_member').then(({ data, error }) => {
      if (alive) setAllowed(!error && data === true);
    });
    return () => { alive = false; };
  }, [userId]);
  return allowed;
}
