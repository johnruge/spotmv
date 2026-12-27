import { useEffect, useState } from "react";
import { MusicError } from "@/lib/music/service";

export type Loaded<T> =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly value: T }
  | { readonly status: "failed"; readonly message: string };

/**
 * Runs `load` when the component appears, and again if `load` changes, so keep
 * it stable with useCallback. An answer that arrives too late is ignored.
 */
export function useLoaded<T>(load: () => Promise<T>): Loaded<T> {
  const [result, setResult] = useState<Loaded<T>>({ status: "loading" });

  useEffect(() => {
    let current = true;
    load().then(
      (value) => current && setResult({ status: "ready", value }),
      (error: unknown) => current && setResult({ status: "failed", message: explain(error) }),
    );
    return () => {
      current = false;
    };
  }, [load]);

  return result;
}

function explain(error: unknown): string {
  switch (error instanceof MusicError ? error.code : null) {
    case "forbidden":
      return "Only the owner can open this playlist.";
    case "not_found":
      return "This playlist no longer exists.";
    case "quota_exceeded":
      return "Spotify isn't taking more requests right now. Try again later.";
    default:
      return "This couldn't be loaded. Reload the page to try again.";
  }
}
