import { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './components/auth/AuthProvider';
import MobileApp from './components/mobile/MobileApp';
import LoginPage from './components/auth/LoginPage';
import ResetPasswordPage, { readResetToken } from './components/auth/ResetPasswordPage';
import Header from './components/layout/Header';
import LeftPanel from './components/layout/LeftPanel';
import CenterPanel from './components/layout/CenterPanel';
import RightPanel from './components/layout/RightPanel';
import HelpPage from './components/common/HelpPage';
import SplashModal from './components/common/SplashModal';
import LiveDashboard from './components/live/LiveDashboard';
import DisclosureTab from './components/stock-detail/DisclosureTab';
import { useWatchlist } from './hooks/useWatchlist';
import { useUserThemes } from './hooks/useUserThemes';
import { useLiveAccessState } from './hooks/useLiveAccess';
import type { ScreenerFilters } from './types/stock';
import './App.css';

export type AppMode = 'theme' | 'screener' | 'watchlist' | 'live' | 'disclosure';

function AppContent() {
  const { user, loading } = useAuth();
  const [picked, setMode] = useState<AppMode | null>(null);      // 사용자가 고른 탭 (null = 아직 안 고름)
  const [selectedThemeId, setSelectedThemeId] = useState<number | null>(null);
  const [selectedStockCode, setSelectedStockCode] = useState<string | null>(null);
  const [screenerFilters, setScreenerFilters] = useState<ScreenerFilters | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [showSplash, setShowSplash] = useState(() => {
    return !localStorage.getItem('siya_splash_seen');
  });

  // 모바일 감지 (768px 미만 또는 모바일 UA)
  const [isMobile, setIsMobile] = useState(() => {
    return window.innerWidth < 768 ||
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  });

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768 ||
        /Android|iPhone|iPad|iPod/i.test(navigator.userAgent));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);
  const watchlist = useWatchlist();
  const userThemes = useUserThemes(user?.id ?? null);
  const { allowed: liveAllowed, checked: liveChecked } = useLiveAccessState();

  // 첫 화면: 실시간 허용 회원은 실시간, 그 외는 테마 분석 (2026-12-23). 허용 회원이 아니면 실시간 탭으로 들어가지 않는다
  const mode: AppMode = picked && !(picked === 'live' && !liveAllowed) ? picked : liveAllowed ? 'live' : 'theme';

  // 다른 계정으로 다시 로그인하면 첫 화면부터
  const userId = user?.id ?? null;
  useEffect(() => { setMode(null); setSelectedStockCode(null); }, [userId]);

  // 최초 접속 시 기본 테마 복사
  useEffect(() => {
    if (user && !userThemes.loading && !userThemes.initialized && userThemes.themes.length === 0) {
      userThemes.initializeFromDefaults();
    }
  }, [user, userThemes.loading, userThemes.initialized, userThemes.themes.length]);

  // 관심종목 토글
  function handleWatchToggle(code: string, currentlyWatched: boolean) {
    if (currentlyWatched) {
      watchlist.remove(code);
    } else {
      watchlist.add(code);
    }
  }

  // 로딩 중 (첫 화면을 정하기 전 포함 — 테마 화면이 잠깐 비쳤다 바뀌지 않게)
  if (loading || (user && !liveChecked && !picked && !isMobile)) {
    return (
      <div className="app">
        <div className="empty-state" style={{ height: '100vh' }}>
          <div className="empty-state-icon">⏳</div>
          <div>시야 로딩 중...</div>
        </div>
      </div>
    );
  }

  // 미로그인 → 로그인 화면
  if (!user) {
    return <LoginPage />;
  }

  // 로그인 완료 → 메인 화면
  // 모바일이면 MobileApp, 데스크톱이면 기존 레이아웃
  if (isMobile) {
    return <MobileApp />;
  }

  return (
    <div className="app">
      <Header
        mode={mode}
        onModeChange={setMode}
        onStockSelect={setSelectedStockCode}
        watchlistCount={watchlist.items.length}
        onHelpOpen={() => setShowHelp(true)}
        liveAllowed={liveAllowed}
      />
      {mode === 'disclosure' || (mode === 'live' && liveAllowed) ? (
        <div className="app-body">
          {mode === 'live'
            ? <LiveDashboard onStockSelect={setSelectedStockCode} selectedCode={selectedStockCode} />
            : <main className="panel center-panel"><DisclosureTab wide onStockSelect={setSelectedStockCode} /></main>}
          {selectedStockCode && (
            <div className="live-detail-wrap">
              <button className="live-detail-close" onClick={() => setSelectedStockCode(null)}>닫기 ✕</button>
              <RightPanel
                stockCode={selectedStockCode}
                isWatched={watchlist.isWatched(selectedStockCode)}
                watchMemo={watchlist.getMemo(selectedStockCode)}
                onWatchToggle={handleWatchToggle}
                onMemoUpdate={watchlist.updateMemo}
              />
            </div>
          )}
        </div>
      ) : (
      <div className="app-body">
        <LeftPanel
          mode={mode}
          selectedThemeId={selectedThemeId}
          onThemeSelect={setSelectedThemeId}
          onFilterApply={setScreenerFilters}
          editMode={editMode}
          onEditModeToggle={() => setEditMode(!editMode)}
          userThemes={userThemes}
        />
        <CenterPanel
          mode={mode}
          selectedThemeId={selectedThemeId}
          selectedStockCode={selectedStockCode}
          screenerFilters={screenerFilters}
          watchlistCodes={watchlist.codes}
          onStockSelect={setSelectedStockCode}
          editMode={editMode}
          userThemes={userThemes}
        />
        <RightPanel
          stockCode={selectedStockCode}
          isWatched={selectedStockCode ? watchlist.isWatched(selectedStockCode) : false}
          watchMemo={selectedStockCode ? watchlist.getMemo(selectedStockCode) : null}
          onWatchToggle={handleWatchToggle}
          onMemoUpdate={watchlist.updateMemo}
        />
      </div>
      )}
      {showHelp && <HelpPage onClose={() => setShowHelp(false)} />}
      {showSplash && <SplashModal onClose={() => { localStorage.setItem('siya_splash_seen', '1'); setShowSplash(false); }} />}
    </div>
  );
}

function App() {
  // 비밀번호 재설정 링크(#reset=…)로 들어오면 로그인 여부와 상관없이 재설정 화면을 먼저 보여 준다
  const [resetToken, setResetToken] = useState(readResetToken);
  useEffect(() => {
    const onHash = () => { const t = readResetToken(); if (t) setResetToken(t); };   // 이미 열려 있는 앱에서 링크를 누른 경우
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  return (
    <AuthProvider>
      {resetToken ? <ResetPasswordPage key={resetToken} token={resetToken} onDone={() => setResetToken(null)} /> : <AppContent />}
    </AuthProvider>
  );
}

export default App;
