import { useSyncExternalStore } from "react";
import { createKernel } from "./kernel/kernel.ts";

export const K = createKernel();

try { K.S.hide = localStorage.getItem("ofin:hide") === "1"; } catch { /* private mode */ }

export function setHide(v: boolean) {
  K.S.hide = v;
  try { localStorage.setItem("ofin:hide", v ? "1" : "0"); } catch { /* private mode */ }
  K.emit("hide");
}

const subscribe = (f: () => void) => K.on(f);
const getVersion = () => K.version;

/** Re-renders the caller whenever the kernel's data or the hide flag changes. */
export function useKernel() {
  useSyncExternalStore(subscribe, getVersion);
  return K;
}

export type LoadState = { status: "loading" } | { status: "ready" } | { status: "error"; message: string };

let loadState: LoadState = { status: "loading" };
const loadSubs = new Set<() => void>();
export async function boot() {
  try {
    await K.reload();
    loadState = { status: "ready" };
  } catch (e) {
    loadState = { status: "error", message: e instanceof Error ? e.message : String(e) };
  }
  loadSubs.forEach((f) => f());
}
export function useLoadState() {
  return useSyncExternalStore((f) => { loadSubs.add(f); return () => { loadSubs.delete(f); }; }, () => loadState);
}

/** Small toast bus: one message at a time, as the old UI did. */
export type Toast = { id: number; text: string; tone?: "ok" | "warn" | "err" };
let toast: Toast | null = null;
let toastId = 0;
const toastSubs = new Set<() => void>();
export function showToast(text: string, tone?: Toast["tone"]) {
  const id = ++toastId;
  toast = { id, text, tone };
  toastSubs.forEach((f) => f());
  setTimeout(() => { if (toast && toast.id === id) { toast = null; toastSubs.forEach((f) => f()); } }, 2800);
}
export function useToast() {
  return useSyncExternalStore((f) => { toastSubs.add(f); return () => { toastSubs.delete(f); }; }, () => toast);
}
