import { useSyncExternalStore } from "react";

let current: string | null = null;
const subs = new Set<() => void>();
export function openTx(id: string | null) { current = id; subs.forEach((f) => f()); }
export function useOpenTx() {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => current);
}
