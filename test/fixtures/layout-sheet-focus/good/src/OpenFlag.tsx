import { useEffect, useRef } from 'react';

export function OpenFlag({ open }: { open: boolean }) {
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) box.current?.focus();
  }, [open]);
  return <input ref={box} />;
}
