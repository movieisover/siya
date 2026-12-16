import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { authStyles as styles } from './LoginPage';

/**
 * 관리자가 만든 1회용 비밀번호 재설정 링크 (src/admin/make_reset_link.py → https://stocksiya.com/#reset=토큰)
 * 토큰은 화면을 여는 것만으로 쓰지 않고 '변경' 버튼을 누를 때 사용한다 — 카톡 링크 미리보기가 1회용 토큰을 소모하는 것 방지.
 */
export function readResetToken(): string | null {
  return window.location.hash.match(/^#reset=([A-Za-z0-9_-]+)$/)?.[1] ?? null;
}

export default function ResetPasswordPage({ token, onDone }: { token: string; onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  function finish() {
    window.history.replaceState(null, '', window.location.pathname);
    onDone();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (password !== confirm) { setError('비밀번호가 일치하지 않습니다.'); return; }
    setLoading(true);
    try {
      // 토큰은 1회용 — 비밀번호 저장만 실패했을 때 다시 눌러도 되도록 확인 여부를 기억한다
      if (!verifiedEmail) {
        const { data, error: e1 } = await supabase.auth.verifyOtp({ type: 'recovery', token_hash: token });
        if (e1 || !data.user) {
          setError('링크가 만료됐거나 이미 사용됐습니다. 관리자에게 새 링크를 요청해 주세요.');
          return;
        }
        setVerifiedEmail(data.user.email ?? '확인됨');
      }
      const { error: e2 } = await supabase.auth.updateUser({ password });
      if (e2) {
        setError(/different from the old/i.test(e2.message) ? '이전과 다른 비밀번호를 입력해 주세요.'
          : /at least|weak/i.test(e2.message) ? '더 길거나 복잡한 비밀번호를 입력해 주세요.'
          : '비밀번호를 저장하지 못했습니다. 잠시 후 다시 눌러 주세요.');
        return;
      }
      finish();   // 로그인된 상태로 바로 메인 화면
    } catch {
      setError('인터넷 연결을 확인하고 다시 눌러 주세요.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <div style={styles.logoSection}>
          <h1 style={styles.logo}>시야</h1>
          <p style={styles.subtitle}>새 비밀번호 설정</p>
        </div>
        <form onSubmit={handleSubmit} style={styles.form}>
          <div style={styles.field}>
            <label style={styles.label} htmlFor="new-pw">새 비밀번호</label>
            <input id="new-pw" type="password" autoComplete="new-password" value={password} required minLength={6}
              onChange={(e) => setPassword(e.target.value)} placeholder="6자 이상" style={styles.input} />
          </div>
          <div style={styles.field}>
            <label style={styles.label} htmlFor="new-pw2">새 비밀번호 확인</label>
            <input id="new-pw2" type="password" autoComplete="new-password" value={confirm} required minLength={6}
              onChange={(e) => setConfirm(e.target.value)} placeholder="비밀번호 다시 입력" style={styles.input} />
          </div>
          {error && <div style={styles.error}>{error}</div>}
          <button type="submit" disabled={loading} style={{ ...styles.button, ...(loading ? styles.buttonDisabled : {}) }}>
            {loading ? '처리 중...' : '비밀번호 변경하고 로그인'}
          </button>
          <button type="button" onClick={finish} style={styles.linkButton}>취소</button>
        </form>
      </div>
    </div>
  );
}
