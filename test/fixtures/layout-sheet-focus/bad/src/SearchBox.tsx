import { useEffect, useRef } from 'react';

export function SearchBox({ onClose }: { onClose: () => void }) {
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    box.current?.focus();
  }, [onClose]);
  return <input ref={box} />;
}
