import { useState } from 'react';
import MobileHeader from './MobileHeader';
import MobileTabBar from './MobileTabBar';
import MobileThemeView from './MobileThemeView';
import MobileScreenerView from './MobileScreenerView';
import MobileWatchlistView from './MobileWatchlistView';
import MobileStockDetail from './MobileStockDetail';
import MobileInstallGuide from './MobileInstallGuide';
import MobileSearch from './MobileSearch';
import LiveDashboard from '../live/LiveDashboard';
import DisclosureTab from '../stock-detail/DisclosureTab';
import HelpPage from '../common/HelpPage';
import { useAuth } from '../auth/AuthProvider';
import { useInstall } from '../../hooks/useInstall';
import { useLiveAccessState } from '../../hooks/useLiveAccess';
import '../../mobile.css';

export type MobileTab = 'theme' | 'screener' | 'watchlist' | 'disclosure' | 'live';

export default function MobileApp() {
  const { signOut } = useAuth();
  const { allowed: liveAllowed, checked: liveChecked } = useLiveAccessState();
  // 첫 화면: 실시간 허용 회원은 실시간, 그 외는 테마 (null = 아직 안 고름)
  const [pickedTab, setActiveTab] = useState<MobileTab | null>(null);
  const activeTab: MobileTab = pickedTab ?? (liveAllowed ? 'live' : 'theme');
  const [selectedStockCode, setSelectedStockCode] = useState<string | null>(null);
  const [selectedStockName, setSelectedStockName] = useState<string | undefined>(undefined);
  const [selectedThemeId, setSelectedThemeId] = useState<number | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [showSearch, setShowSearch] = useState(false);

  // 설치 유도: 설치한 앱으로 열었거나 이전에 "계속"을 고른 경우 건너뜀. 앱이 아니면 헤더의 "앱설치"는 항상 보인다
  const { installed } = useInstall();
  const [showInstall, setShowInstall] = useState(!installed && !localStorage.getItem('siya_install_dismissed'));

  function handleInstallDismiss() {
    localStorage.setItem('siya_install_dismissed', '1');
    setShowInstall(false);
  }

  function handleTabChange(tab: MobileTab) {
    setActiveTab(tab);
    setSelectedStockCode(null);
    setSelectedStockName(undefined);
  }

  function handleStockSelect(code: string, name?: string) {
    setSelectedStockCode(code);
    setSelectedStockName(name);
  }

  function handleBack() {
    setSelectedStockCode(null);
    setSelectedStockName(undefined);
  }

  // ── 설치 유도 화면 ──
  if (showInstall) {
    return (
      <div className="mobile-app">
        <MobileInstallGuide onDismiss={handleInstallDismiss} />
      </div>
    );
  }

  if (!liveChecked && !pickedTab) {
    return <div className="mobile-app"><div className="empty-state" style={{ height: '100vh' }}><div className="empty-state-icon">⏳</div><div>시야 로딩 중...</div></div></div>;
  }

  // ── 주 화면 ──
  return (
    <div className="mobile-app">
      {/* 종목 상세일 때는 헤더 숨김 (상세 내부 뒤로가기 바 사용) */}
      {!selectedStockCode && (
        <MobileHeader
          onSearchOpen={() => setShowSearch(true)}
          onHelpOpen={() => setShowHelp(true)}
          onSignOut={signOut}
          onInstallOpen={!installed ? () => setShowInstall(true) : undefined}
        />
      )}

      <main className="mobile-main">
        {selectedStockCode ? (
          <MobileStockDetail
            stockCode={selectedStockCode}
            stockName={selectedStockName}
            onBack={handleBack}
          />
        ) : (
          <>
            {activeTab === 'theme' && (
              <MobileThemeView
                selectedStockCode={selectedStockCode}
                selectedThemeId={selectedThemeId}
                onThemeSelect={setSelectedThemeId}
                onStockSelect={handleStockSelect}
              />
            )}
            {activeTab === 'screener' && (
              <MobileScreenerView
                selectedStockCode={selectedStockCode}
                onStockSelect={handleStockSelect}
              />
            )}
            {activeTab === 'watchlist' && (
              <MobileWatchlistView
                selectedStockCode={selectedStockCode}
                onStockSelect={handleStockSelect}
              />
            )}
            {activeTab === 'live' && liveAllowed && (
              <LiveDashboard onStockSelect={handleStockSelect} selectedCode={selectedStockCode} />
            )}
            {activeTab === 'disclosure' && (
              <div className="mobile-disclosure-wrap">
                <div className="mobile-list-header">공시사항</div>
                <DisclosureTab />
              </div>
            )}
          </>
        )}
      </main>

      {/* 종목 상세일 때는 탭바 숨김 */}
      {!selectedStockCode && (
        <MobileTabBar activeTab={activeTab} onTabChange={handleTabChange} liveAllowed={liveAllowed} />
      )}

      {showHelp && <HelpPage onClose={() => setShowHelp(false)} />}
      {showSearch && (
        <MobileSearch
          onSelect={handleStockSelect}
          onClose={() => setShowSearch(false)}
        />
      )}
    </div>
  );
}
