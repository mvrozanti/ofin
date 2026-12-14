import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./design/tokens.css";
import "./design/base.css";
import "./design/controls.css";
import { App } from "./App.tsx";
import { fixLegacy } from "./router.ts";
import { boot } from "./store.ts";

fixLegacy();
void boot();
createRoot(document.getElementById("root") as HTMLElement).render(<StrictMode><App /></StrictMode>);
