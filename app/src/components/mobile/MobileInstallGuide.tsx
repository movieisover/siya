import { useState } from 'react';

import { INSTALL_STEPS, useInstall } from '../../hooks/useInstall';

interface MobileInstallGuideProps {
  onDismiss: () => void;
}

export default function MobileInstallGuide({ onDismiss }: MobileInstallGuideProps) {
  const { browser, canPrompt, install } = useInstall();
  const [installing, setInstalling] = useState(false);

  async function handleInstall() {
    setInstalling(true);
    const ok = await install();
    setInstalling(false);
    if (ok) onDismiss();
  }

  return (
    <div className="install-screen">
      {/* 앱 아이콘 */}
      <div className="install-icon">
        <img src="/icon-512.svg" alt="시야 아이콘" />
      </div>

      <h1 className="install-title">시야</h1>
      <p className="install-subtitle">가치를 보는 눈</p>
      <p className="install-desc">
        홈 화면에 설치하면 브라우저 없이<br />
        앱처럼 풀스크린으로 사용할 수 있습니다.
      </p>

      {canPrompt || installing ? (
        /* 안드로이드 크롬 — 원클릭 설치 */
        <button className="install-btn" onClick={handleInstall} disabled={installing}>
          {installing ? '설치 중...' : '📲 홈 화면에 설치'}
        </button>
      ) : (
        /* 아이폰, 또는 브라우저가 설치 신호를 주지 않을 때 — 메뉴로 직접 설치 */
        <>
          <div className="install-ios-guide">
            {INSTALL_STEPS[browser].map((text, i) => (
              <div className="install-step" key={text}>
                <span className="install-step-num">{i + 1}</span>
                <span>{text}</span>
              </div>
            ))}
          </div>
          <p className="install-already">이미 설치하셨다면 홈 화면의 "시야"를 열면 됩니다.</p>
        </>
      )}

      <button className="install-skip" onClick={onDismiss}>
        설치 없이 브라우저에서 계속 →
      </button>
    </div>
  );
}
