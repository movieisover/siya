import { useState } from 'react';
import { createPortal } from 'react-dom';
import { INSTALL_STEPS, useInstall } from '../../hooks/useInstall';

/** PC 상단 "앱설치" 버튼. 설치한 앱으로 열었을 때는 숨긴다 */
export default function InstallButton() {
  const { installed, browser, canPrompt, install } = useInstall();
  const [guide, setGuide] = useState(false);
  if (installed) return null;
  return (
    <>
      <button className="install-pc-btn" onClick={() => { if (canPrompt) install(); else setGuide(true); }}>앱설치</button>
      {guide && createPortal(
        <div className="dsc-layer-backdrop" onClick={() => setGuide(false)}>
          <div className="install-guide" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="앱 설치 방법">
            <h3>시야를 앱으로 설치하기</h3>
            <ol>{INSTALL_STEPS[browser].map((s) => <li key={s}>{s}</li>)}</ol>
            <p>이미 설치하셨다면 바탕화면이나 시작 메뉴의 "시야"를 열면 됩니다.</p>
            <button className="dsc-layer-btn" onClick={() => setGuide(false)}>닫기</button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
