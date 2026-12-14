import { useSyncExternalStore } from "react";

export type Section = "perguntas" | "pergunte" | "lancamentos" | "dados" | "sql";
export interface Route {
  section: Section;
  parts: string[];
  q: URLSearchParams;
}

const subs = new Set<() => void>();
let cached: { key: string; route: Route } | null = null;

const LEGACY: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^\/m\/(\d{4}-\d{2})$/, (m) => "/perguntas/fechou?m=" + m[1]],
  [/^\/caixa$/, () => "/perguntas/pendencias"],
  [/^\/fluxo$/, () => "/perguntas/fluxo"],
  [/^\/documentos\/(.+)$/, (m) => "/dados/documentos/" + m[1]],
  [/^\/documentos$/, () => "/dados"],
  [/^\/regras$/, () => "/dados/regras"],
];

function parse(): Route {
  const key = location.pathname + location.search;
  if (cached && cached.key === key) return cached.route;
  const path = location.pathname.replace(/\/+$/, "") || "/";
  const parts = path.split("/").filter(Boolean).map(decodeURIComponent);
  const first = parts[0] as Section | undefined;
  const section: Section = first && ["perguntas", "pergunte", "lancamentos", "dados", "sql"].includes(first) ? first : "perguntas";
  const route = { section, parts: parts.slice(1), q: new URLSearchParams(location.search) };
  cached = { key, route };
  return route;
}

export function fixLegacy() {
  const path = location.pathname.replace(/\/+$/, "");
  for (const [re, to] of LEGACY) {
    const m = path.match(re);
    if (m) { history.replaceState(null, "", to(m)); return; }
  }
}

export function navigate(to: string, opts?: { replace?: boolean }) {
  if (to === location.pathname + location.search) return;
  if (opts && opts.replace) history.replaceState(null, "", to); else history.pushState(null, "", to);
  subs.forEach((f) => f());
}

/** Rewrites one query parameter of the current route without adding history entries. */
export function setParam(key: string, value: string | null, opts?: { push?: boolean }) {
  const q = new URLSearchParams(location.search);
  if (value === null || value === "") q.delete(key); else q.set(key, value);
  const s = q.toString();
  navigate(location.pathname + (s ? "?" + s : ""), { replace: !(opts && opts.push) });
}

window.addEventListener("popstate", () => subs.forEach((f) => f()));

export function useRoute(): Route {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, parse);
}
