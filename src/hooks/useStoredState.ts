import { useCallback, useEffect, useState } from "react";

/** useState that remembers its value in localStorage (read after hydration). */
export function useStoredState<T>(key: string, initial: T) {
  const storageKey = `the-lads:${key}`;
  const [value, setValue] = useState<T>(initial);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw !== null) setValue(JSON.parse(raw) as T);
    } catch {
      /* ignore */
    }
  }, [storageKey]);

  const set = useCallback(
    (next: T) => {
      setValue(next);
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        /* ignore */
      }
    },
    [storageKey],
  );

  return [value, set] as const;
}
