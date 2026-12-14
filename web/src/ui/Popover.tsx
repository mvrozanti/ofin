import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";

/** A button that opens a small panel beside it; outside click or Escape closes it. */
export function Popover({ label, children, className, title, ariaLabel }: { label: ReactNode; children: ReactNode | ((close: () => void) => ReactNode); className?: string; title?: string; ariaLabel?: string }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const close = () => setOpen(false);

  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const r = btn.current.getBoundingClientRect();
    const w = Math.min(360, window.innerWidth - 24);
    const left = Math.max(12, Math.min(r.left, window.innerWidth - w - 12));
    const below = r.bottom + 6;
    const h = pop.current ? pop.current.offsetHeight : 160;
    const top = below + h > window.innerHeight - 8 ? Math.max(8, r.top - h - 6) : below;
    setPos({ top, left });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { const t = e.target as Node; if (pop.current && !pop.current.contains(t) && btn.current && !btn.current.contains(t)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const away = () => setOpen(false);
    document.addEventListener("mousedown", off, true);
    document.addEventListener("keydown", esc);
    window.addEventListener("resize", away);
    return () => { document.removeEventListener("mousedown", off, true); document.removeEventListener("keydown", esc); window.removeEventListener("resize", away); };
  }, [open]);

  return (
    <>
      <button ref={btn} type="button" className={className} title={title} aria-label={ariaLabel} aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}>{label}</button>
      {open ? createPortal(
        <div ref={pop} className="pop enter" role="dialog" style={pos ? { top: pos.top, left: pos.left } : { visibility: "hidden", top: 0, left: 0 }}>
          {typeof children === "function" ? children(close) : children}
        </div>, document.body) : null}
    </>
  );
}

/** ⓘ beside a number: how it is computed, in plain words. */
export function Info({ title = "como é calculado", children }: { title?: string; children: ReactNode }) {
  return (
    <Popover label="ⓘ" className="info-btn" ariaLabel="de onde vem este número" title="de onde vem este número">
      <h4>{title}</h4>
      <div>{children}</div>
    </Popover>
  );
}
