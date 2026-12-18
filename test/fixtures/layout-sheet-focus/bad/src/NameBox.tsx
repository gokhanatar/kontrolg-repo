import { useEffect, useRef } from 'react';

export function NameBox() {
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    box.current?.focus();
  });
  return <input ref={box} />;
}
