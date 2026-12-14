import { defineConfig } from "vite";
import type { Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// OFIN_FIXTURE=1 npm run dev serves the made-up bundle from test/fixture.ts instead of a
// backend, so the UI can be looked at (and screenshotted) without any real data.
function fixture(): Plugin {
  return {
    name: "ofin-fixture",
    apply: "serve",
    async configureServer(server) {
      if (!process.env.OFIN_FIXTURE) return;
      const { makeBundle } = (await server.ssrLoadModule("/test/fixture.ts")) as typeof import("./test/fixture.ts");
      const staticDir = fileURLToPath(new URL("../src/ofin/static/", import.meta.url));
      server.middlewares.use((req, res, next) => {
        const url = (req.url || "").split("?")[0];
        if (url === "/api/bundle") { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(makeBundle(7))); return; }
        if (url === "/api/theme") { res.statusCode = 204; res.end(); return; }
        if (url.startsWith("/static/") && /^[a-z]+\.(css|js)$/.test(url.slice(8))) {
          res.setHeader("Content-Type", url.endsWith(".css") ? "text/css" : "text/javascript");
          res.end(readFileSync(staticDir + url.slice(8)));
          return;
        }
        if (req.method === "POST" && url === "/api/ask") {
          let raw = "";
          req.on("data", (c) => (raw += c));
          req.on("end", () => {
            const body = JSON.parse(raw || "{}");
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify(body.stage === "sql"
              ? { sql: "SELECT mes, ROUND(SUM(gasto), 2) AS gasto FROM lancamentos WHERE lower(descricao) LIKE '%uber%' GROUP BY mes ORDER BY mes", text: "gasto com Uber por mês (exemplo: no modo de exemplo o Claude não é chamado)" }
              : { text: "Resposta de exemplo: no modo de exemplo o Claude não é chamado; a tabela acima é o resultado real da consulta." }));
          });
          return;
        }
        if (req.method !== "GET" && url.startsWith("/api/")) { res.statusCode = 403; res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify({ detail: "dados de exemplo: nada é gravado" })); return; }
        next();
      });
    },
  };
}

// The build lands inside the Python package so the wheel (and the Docker image) carry it;
// FastAPI serves it from there. `npm run dev` proxies the API to a local uvicorn.
export default defineConfig({
  plugins: [react(), fixture()],
  base: "/",
  build: { outDir: "../src/ofin/webdist", emptyOutDir: true, assetsDir: "assets", chunkSizeWarningLimit: 700 },
  server: {
    host: "127.0.0.1",
    port: 5174,
    strictPort: true,
    proxy: process.env.OFIN_FIXTURE ? {} : {
      "/api": { target: process.env.OFIN_API ?? "http://127.0.0.1:8080", changeOrigin: true },
      "/static": { target: process.env.OFIN_API ?? "http://127.0.0.1:8080", changeOrigin: true },
    },
  },
});
