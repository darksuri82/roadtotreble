import { useCallback, useEffect, useRef, useState } from 'react';

const COPIED_MS = 1800;

async function writeText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // a blocked clipboard: the same prompt-free textarea the multiplayer lobby uses
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  }
}

/** One tap copying: `copiedKey` names the button that shows '복사됨' for 1.8 seconds. */
export function useCopyText(): {
  copiedKey: string | null;
  copy: (key: string, text: string) => Promise<void>;
} {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const copy = useCallback(async (key: string, text: string) => {
    await writeText(text);
    setCopiedKey(key);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setCopiedKey(null);
    }, COPIED_MS);
  }, []);

  return { copiedKey, copy };
}
