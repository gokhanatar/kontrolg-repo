import { useEffect, useRef } from 'react';

export function NoteSheet({ onClose }: { onClose: () => void }) {
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { field.current?.focus(); }, [onClose]);
  return (
    <div role="dialog" className="sheet">
      <textarea ref={field} />
      <button onClick={onClose}>Done</button>
    </div>
  );
}
