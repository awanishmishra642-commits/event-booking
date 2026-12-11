import { useEffect, useRef, useState } from 'react';

/**
 * A draft value for an input that commits after the user pauses typing.
 * If `value` changes from outside (e.g. "Clear filters"), the draft follows it.
 * The timer runs from the last keystroke only: parent re-renders don't restart it.
 */
export function useDebouncedDraft(value: string, commit: (next: string) => void, delayMs = 300) {
  const [draft, setDraft] = useState(value);
  const [synced, setSynced] = useState(value);
  if (value !== synced) {
    setSynced(value);
    setDraft(value);
  }

  const commitRef = useRef(commit);
  useEffect(() => {
    commitRef.current = commit;
  }, [commit]);

  useEffect(() => {
    if (draft === value) return;
    const timer = setTimeout(() => commitRef.current(draft), delayMs);
    return () => clearTimeout(timer);
  }, [draft, value, delayMs]);

  return [draft, setDraft] as const;
}
