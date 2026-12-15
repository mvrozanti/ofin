import { navigate, setParam } from "../router.ts";
import type { Filter } from "../kernel/types.ts";
import { K } from "../store.ts";

/** Opens Lançamentos with a filter; the filter travels in the URL so back/forward and links work. */
export function showTx(F: Filter) {
  navigate("/lancamentos?f=" + encodeURIComponent(JSON.stringify(F)));
}
export function openDoc(id: string) { navigate("/dados/documentos/" + encodeURIComponent(id)); }
export function setMonth(m: string) { if (K.closedMonths().includes(m)) setParam("m", m); }
export const monthRange = (m: string): Filter => ({ preset: "custom", from: m + "-01", to: K.monthEnd(m) });
/** The last n months up to and including m. */
export const lastMonths = (m: string, n: number) => K.months().filter((x) => x <= m).slice(-n);
/** The month last looked at in Perguntas, so Lançamentos counts its periods from there. */
let viewed: string | null = null;
export const viewMonth = (m: string) => { viewed = m; };
export const anchorMonth = () => (viewed && K.closedMonths().includes(viewed) ? viewed : (K.closedMonth() as string));
/** A period chip names its month or year: there is never data for the current month, so "mês" alone says nothing. */
export const presetLabel = (p: { k: string; label: string }, anchor: string) => (p.k === "mes" ? K.mLabel(anchor) : p.k === "ano" ? anchor.slice(0, 4) : p.label);
export const PLAN_FROM = "2025-01";
