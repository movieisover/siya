import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { Disclosure } from '../../hooks/useDisclosures';
import { disclosureWhen } from '../../hooks/useDisclosures';

/** 공시 내용을 화면을 떠나지 않고 보는 레이어 (DART 원문 화면을 그대로 띄운다) */
export default function DisclosureLayer({ disclosure: d, onClose }: { disclosure: Disclosure; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <div className="dsc-layer-backdrop" onClick={onClose}>
      <div className="dsc-layer" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`${d.corp_name} 공시`}>
        <div className="dsc-layer-head">
          <strong>{d.corp_name}</strong>
          <span className="dsc-layer-title">{d.report_name}</span>
          <span className="dsc-layer-when">{disclosureWhen(d)}</span>
          {d.dart_url && <a className="dsc-layer-btn" href={d.dart_url} target="_blank" rel="noopener noreferrer">원문 열기 ↗</a>}
          <button className="dsc-layer-btn" onClick={onClose}>닫기 ✕</button>
        </div>
        {d.dart_url
          ? <iframe className="dsc-layer-frame" src={d.dart_url} title={d.report_name}
              sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms allow-downloads" />
          : <div className="empty-state">원문 주소가 없습니다</div>}
      </div>
    </div>,
    document.body,
  );
}
