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
export const PLAN_FROM = "2025-01";
