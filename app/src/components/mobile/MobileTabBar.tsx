import type { MobileTab } from './MobileApp';

interface MobileTabBarProps {
  activeTab: MobileTab;
  onTabChange: (tab: MobileTab) => void;
  /** 실시간 허용 회원만 '실시간' 탭 표시 */
  liveAllowed?: boolean;
}

const TABS: { id: MobileTab; label: string; icon: string }[] = [
  { id: 'theme',    label: '테마',    icon: '📊' },
  { id: 'screener', label: '스크리너', icon: '🔍' },
  { id: 'watchlist',label: '관심종목', icon: '⭐' },
  { id: 'disclosure',label: '공시·뉴스',   icon: '📋' },
  { id: 'live',     label: '실시간',  icon: '📡' },
];

export default function MobileTabBar({ activeTab, onTabChange, liveAllowed = false }: MobileTabBarProps) {
  return (
    <nav className="mobile-tabbar">
      {TABS.filter((tab) => tab.id !== 'live' || liveAllowed).map((tab) => (
        <button
          key={tab.id}
          className={`mobile-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
          onClick={() => onTabChange(tab.id)}
        >
          <span className="mobile-tab-icon">{tab.icon}</span>
          <span className="mobile-tab-label">{tab.label}</span>
        </button>
      ))}
    </nav>
  );
}
