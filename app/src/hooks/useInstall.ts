import { useCallback, useEffect, useState } from 'react';

// beforeinstallprompt 이벤트 타입 (브라우저 표준 미포함이라 직접 선언)
export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type InstallBrowser = 'ios' | 'inapp' | 'samsung' | 'android' | 'mac-safari' | 'firefox' | 'desktop';

function detectBrowser(): InstallBrowser {
  const ua = navigator.userAgent;
  if (/KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|; wv\)/i.test(ua)) return 'inapp';      // 앱 안의 브라우저는 설치를 지원하지 않는다
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/SamsungBrowser/i.test(ua)) return 'samsung';
  if (/Android/i.test(ua)) return 'android';
  if (/Firefox/i.test(ua)) return 'firefox';
  if (/Macintosh/i.test(ua) && /Safari/i.test(ua) && !/Chrome|Chromium|Edg/i.test(ua)) return 'mac-safari';
  return 'desktop';
}

/**
 * 앱(PWA) 설치 — PC·모바일 공용.
 * 브라우저의 설치 신호(beforeinstallprompt)는 앱을 지운 직후나 설치 창을 닫은 뒤 한동안 오지 않는다.
 * 그래서 신호가 없어도 버튼은 보이고, 누르면 브라우저 메뉴로 설치하는 방법을 안내한다 (2026-12-23).
 */
export function useInstall() {
  const [prompt, setPrompt] = useState<BeforeInstallPromptEvent | null>(() => (window.__siyaInstallPrompt as BeforeInstallPromptEvent) ?? null);
  const [installed] = useState(() =>
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true);
  const [browser] = useState(detectBrowser);

  useEffect(() => {
    // 신호는 main.tsx 가 전역으로 잡아 두고 알려 준다
    const sync = () => setPrompt((window.__siyaInstallPrompt as BeforeInstallPromptEvent) ?? null);
    sync();
    window.addEventListener('siya-install-available', sync);
    window.addEventListener('appinstalled', sync);
    return () => {
      window.removeEventListener('siya-install-available', sync);
      window.removeEventListener('appinstalled', sync);
    };
  }, []);

  /** 브라우저 설치 창을 띄운다. 신호는 한 번만 쓸 수 있어 바로 비운다. 설치하면 true */
  const install = useCallback(async () => {
    if (!prompt) return false;
    window.__siyaInstallPrompt = null;
    setPrompt(null);
    await prompt.prompt();
    return (await prompt.userChoice).outcome === 'accepted';
  }, [prompt]);

  return { installed, browser, canPrompt: prompt !== null, install };
}

/** 브라우저별 수동 설치 순서 */
export const INSTALL_STEPS: Record<InstallBrowser, string[]> = {
  ios: ['아래쪽(또는 위쪽)의 공유 버튼을 누르세요', '"홈 화면에 추가"를 고르세요', '오른쪽 위 "추가"를 누르세요'],
  inapp: ['지금 화면은 다른 앱 안에서 열려 있어 설치할 수 없습니다', '메뉴에서 "다른 브라우저로 열기"를 누르거나, 크롬에서 stocksiya.com 을 여세요'],
  samsung: ['아래쪽 메뉴(≡)를 누르세요', '"현재 페이지 추가"를 누르세요', '"홈 화면"을 고르세요'],
  android: ['크롬 오른쪽 위 메뉴(⋮)를 누르세요', '"홈 화면에 추가"(또는 "앱 설치")를 누르세요', '"설치"를 누르세요'],
  'mac-safari': ['화면 맨 위 메뉴에서 "파일"을 누르세요', '"Dock에 추가"를 고르세요'],
  firefox: ['이 브라우저는 앱 설치를 지원하지 않을 수 있습니다', '크롬이나 엣지에서 stocksiya.com 을 여세요'],
  desktop: ['주소창 오른쪽 끝의 설치 아이콘을 누르세요', '아이콘이 없으면 — 크롬: 메뉴(⋮) → 전송, 저장, 공유 → "페이지를 앱으로 설치"', '엣지: 메뉴(…) → 앱 → "이 사이트를 앱으로 설치"'],
};
