import { useCallback, useEffect, useRef, useState } from "react";

export type AsyncState<T> =
  | { status: "loading"; data: null; error: null }
  | { status: "ready"; data: T; error: null }
  | { status: "error"; data: null; error: string };

/**
 * Runs an async loader on mount and whenever `reload()` is called.
 * `loader` must be stable (module-level function or useCallback).
 */
export function useAsync<T>(loader: () => Promise<T>, errorMessage: string) {
  const [state, setState] = useState<AsyncState<T>>({ status: "loading", data: null, error: null });
  const [nonce, setNonce] = useState(0);
  const messageRef = useRef(errorMessage);

  useEffect(() => {
    let cancelled = false;
    loader()
      .then((data) => {
        if (!cancelled) setState({ status: "ready", data, error: null });
      })
      .catch((err: unknown) => {
        console.error(messageRef.current, err);
        if (!cancelled) setState({ status: "error", data: null, error: messageRef.current });
      });
    return () => {
      cancelled = true;
    };
  }, [loader, nonce]);

  const reload = useCallback(() => {
    setState({ status: "loading", data: null, error: null });
    setNonce((n) => n + 1);
  }, []);

  return { ...state, reload };
}
