import { Suspense, lazy, useEffect, useState } from "react";
import { navigate, useRoute } from "./router.ts";
import type { Section } from "./router.ts";
import { K, setHide, useKernel, useLoadState, useToast } from "./store.ts";
import { Icon } from "./shell/icons.tsx";
import { Drawer } from "./ledger/Drawer.tsx";
import QuestionsSection from "./questions/QuestionsSection.tsx";
import "./shell/shell.css";

const Ledger = lazy(() => import("./ledger/Ledger.tsx"));
const DataSection = lazy(() => import("./data/DataSection.tsx"));
const Notebook = lazy(() => import("./sql/Notebook.tsx"));
const Ask = lazy(() => import("./ask/Ask.tsx"));

const NAV: { key: Section; label: string; icon: string; sub: string }[] = [
  { key: "perguntas", label: "Perguntas", icon: "questions", sub: "uma pergunta por vez, respondida com os seus extratos" },
  { key: "pergunte", label: "Pergunte", icon: "ask", sub: "pergunte qualquer coisa em português; o Claude escreve o SQL e o ofin roda" },
  { key: "lancamentos", label: "Lançamentos", icon: "ledger", sub: "todos os lançamentos, com filtros e categorização" },
  { key: "dados", label: "Dados", icon: "data", sub: "os PDFs importados, o que falta baixar e as regras de categoria" },
  { key: "sql", label: "SQL", icon: "sql", sub: "consultas só de leitura sobre as tabelas do ofin" },
];

function Content({ section }: { section: Section }) {
  if (section === "perguntas") return <QuestionsSection />;
  return (
    <Suspense fallback={<div className="shell-loading dim">carregando…</div>}>
      {section === "lancamentos" ? <Ledger /> : section === "dados" ? <DataSection /> : section === "sql" ? <Notebook /> : <Ask />}
    </Suspense>
  );
}

function ToastHost() {
  const t = useToast();
  if (!t) return null;
  return <div className={"toast enter" + (t.tone ? " is-" + t.tone : "")} role="status">{t.text}</div>;
}

export function App() {
  const route = useRoute();
  const load = useLoadState();
  const k = useKernel();
  const [navOpen, setNavOpen] = useState(false);
  const current = NAV.find((n) => n.key === route.section) || NAV[0];

  useEffect(() => {
    const t = route.section === "perguntas" ? "" : " · " + current.label.toLowerCase();
    document.title = "ofin" + t;
  }, [route.section, current.label]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && el.closest && el.closest("input,textarea,select,[contenteditable=true],.cm-editor")) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const go: Record<string, string> = { "1": "/", "2": "/pergunte", "3": "/lancamentos", "4": "/dados", "5": "/sql" };
      if (go[e.key]) { e.preventDefault(); navigate(go[e.key]); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="shell">
      <nav className={"rail" + (navOpen ? " is-open" : "")} aria-label="navegação">
        <a className="rail-brand" href="/" onClick={(e) => { e.preventDefault(); navigate("/"); setNavOpen(false); }}>
          <span className="rail-mark" aria-hidden="true">o</span>
          <span className="rail-word">ofin</span>
        </a>
        <div className="rail-list">
          {NAV.map((n, i) => (
            <button key={n.key} type="button" className={"rail-item" + (route.section === n.key ? " is-active" : "")} aria-current={route.section === n.key ? "page" : undefined}
              title={n.label + " (" + (i + 1) + ")"} onClick={() => { navigate(n.key === "perguntas" ? "/" : "/" + n.key); setNavOpen(false); }}>
              <Icon name={n.icon} />
              <span>{n.label}</span>
            </button>
          ))}
        </div>
        <div className="rail-foot">
          <button type="button" className="rail-item" onClick={() => setHide(!k.S.hide)} title="esconde os valores (modo discreto)">
            <Icon name={k.S.hide ? "eyeoff" : "eye"} />
            <span>{k.S.hide ? "mostrar valores" : "esconder valores"}</span>
          </button>
          <a className="rail-item" href="/logout">
            <Icon name="logout" />
            <span>sair{k.S.user ? " (" + k.S.user + ")" : ""}</span>
          </a>
        </div>
      </nav>
      <button type="button" className={"rail-scrim" + (navOpen ? " is-open" : "")} aria-label="fechar menu" tabIndex={navOpen ? 0 : -1} onClick={() => setNavOpen(false)} />
      <div className="shell-main">
        <header className="topbar">
          <button type="button" className="topbar-menu mv-btn is-icon" aria-label="abrir menu" onClick={() => setNavOpen(true)}><Icon name="menu" /></button>
          <div className="topbar-titles">
            <h1 className="topbar-title">{current.label}</h1>
            <p className="topbar-sub">{current.sub}</p>
          </div>
          {K.S.lock && load.status === "ready" ? <span className="mv-pill is-warn" title="esta instância não grava nada sem login">só leitura</span> : null}
        </header>
        <main className="shell-content">
          {load.status === "loading" ? <div className="shell-loading dim">carregando os lançamentos…</div> :
            load.status === "error" ? (
              <div className="empty-state">
                <h2>não deu pra carregar</h2>
                <p>{load.message}</p>
                <a className="mv-btn is-primary" href="/login">entrar</a>
              </div>
            ) : !k.TX.length ? (
              <div className="empty-state">
                <h2>nenhum extrato importado</h2>
                <p>baixe o primeiro extrato, salve em ~/Documents/fin e rode scripts/sync-import.sh.</p>
              </div>
            ) : (
              <div key={route.section} className="shell-section enter"><Content section={route.section} /></div>
            )}
        </main>
      </div>
      <Drawer />
      <ToastHost />
    </div>
  );
}
