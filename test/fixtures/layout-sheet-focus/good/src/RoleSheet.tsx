import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

export function RoleSheet({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    box.current?.focus();
  }, []);
  return createPortal(
    <div className="backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true">
        <input ref={box} />
        {children}
        <button aria-label="Close" onClick={onClose}>x</button>
      </div>
    </div>,
    document.body,
  );
}
