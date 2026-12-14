import type { SVGProps } from "react";

const P: Record<string, string> = {
  questions: "M4 5h16M4 12h10M4 19h7M17 15l2 2 3-4",
  ask: "M4 5h16v11H9l-5 4zM8 9h8M8 12h5",
  ledger: "M5 4h14v16H5zM8 8h8M8 12h8M8 16h5",
  data: "M6 3h9l3 3v15H6zM14 3v4h4M9 12h6M9 16h6",
  sql: "M4 7c0-2 16-2 16 0s-16 2-16 0zm0 0v10c0 2 16 2 16 0V7M4 12c0 2 16 2 16 0",
  menu: "M4 7h16M4 12h16M4 17h16",
  x: "M6 6l12 12M18 6L6 18",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zm10-3a3 3 0 100 6 3 3 0 000-6z",
  eyeoff: "M3 3l18 18M10.6 5.1A10 10 0 0112 5c6 0 10 7 10 7a18 18 0 01-3.3 4M6.6 6.6C3.9 8.4 2 12 2 12s4 7 10 7c1.7 0 3.2-.5 4.5-1.2",
  prev: "M15 6l-6 6 6 6",
  next: "M9 6l6 6-6 6",
  search: "M11 4a7 7 0 100 14 7 7 0 000-14zm9 16l-4-4",
  check: "M5 12l5 5 9-10",
  lock: "M7 11V8a5 5 0 0110 0v3M5 11h14v10H5z",
  dl: "M12 4v11m-5-5l5 5 5-5M5 20h14",
  copy: "M8 8h11v11H8zM5 16V5h11",
  logout: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10",
  send: "M4 12l16-8-6 16-3-7z",
  play: "M7 5l12 7-12 7z",
};

export function Icon({ name, size = 18, ...rest }: { name: keyof typeof P | string; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      <path d={P[name] || ""} />
    </svg>
  );
}
