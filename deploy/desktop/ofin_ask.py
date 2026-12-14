"""ofin-ask: the desktop end of Pergunte.

ofin on the VPS posts {"system": ..., "prompt": ...}; this runs the Claude CLI once and answers
{"text": ...}. The model can only read its prompt and write text, held there by two walls taken
from Chess Lens (ADR-040):

1. The CLI starts with every capability off (no tools, no MCP servers, no skills or slash
   commands, no hooks, no session files), and its own startup report is checked on every call:
   anything it says it was given kills the call before a word of output is used.
2. It runs under bubblewrap with an empty home, private /tmp and /run, the Nix store read-only
   and only the files DNS and TLS need. No /home/m, no repo, no secrets but the one token.

--bare would be tidier but makes the CLI ignore the OAuth token, so it stays off; the empty home
is what keeps CLAUDE.md, plugins and hooks away instead.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

BIND = os.environ.get("OFIN_ASK_BIND", "0.0.0.0")
PORT = int(os.environ.get("OFIN_ASK_PORT", "6692"))
ALLOW = {x.strip() for x in os.environ.get("OFIN_ASK_ALLOW", "127.0.0.1,100.84.78.83").split(",") if x.strip()}
MODEL = os.environ.get("OFIN_ASK_MODEL", "sonnet")
TIMEOUT = int(os.environ.get("OFIN_ASK_TIMEOUT", "120"))
TOKEN_FILE = Path(os.environ.get("OFIN_ASK_TOKEN_FILE", Path.home() / ".config/ofin-ask/token"))
MAX_BODY = 200_000
HOME = "/home/ask"
NETWORK_PATHS = ["/etc/resolv.conf", "/etc/nsswitch.conf", "/etc/hosts", "/etc/ssl", "/etc/static", "/run/systemd/resolve", "/run/nscd"]
LOCKED_DOWN = [
    "--output-format", "stream-json", "--verbose",
    "--tools", "",
    "--strict-mcp-config",
    "--disable-slash-commands",
    "--no-session-persistence",
    "--settings", '{"disableAllHooks":true}',
]
ONE_AT_A_TIME = threading.Lock()


class Refused(Exception):
    pass


def store_path(name: str) -> str:
    found = shutil.which(name)
    if not found:
        raise Refused(f"{name} não está no PATH")
    real = os.path.realpath(found)
    if not real.startswith("/nix/store/"):
        raise Refused(f"{name} não está na Nix store ({real})")
    return real


def violations(init: dict) -> list[str]:
    out = []
    for key in ("tools", "mcp_servers", "slash_commands", "skills"):
        v = init.get(key)
        if not isinstance(v, list):
            out.append(f"{key} não informado")
        elif v:
            out.append(f"{key}: " + " ".join(str(x.get("name", x) if isinstance(x, dict) else x) for x in v))
    for p in init.get("plugins") or []:
        if isinstance(p, dict) and p.get("path") != "builtin":
            out.append(f"plugin: {p.get('name')}")
    return out


def run_claude(system: str, prompt: str) -> str:
    if not TOKEN_FILE.is_file():
        raise Refused(f"falta o token do Claude em {TOKEN_FILE} (rode deploy/desktop/set-token.sh)")
    token = TOKEN_FILE.read_text().strip()
    if not Path("/nix/store").is_dir():
        raise Refused("sem /nix/store pra montar só-leitura")
    bwrap, claude = store_path("bwrap"), store_path("claude")
    argv = [bwrap, "--unshare-all", "--share-net", "--die-with-parent", "--new-session",
            "--ro-bind", "/nix/store", "/nix/store", "--proc", "/proc", "--dev", "/dev",
            "--tmpfs", "/tmp", "--tmpfs", "/run", "--tmpfs", "/home", "--dir", "/etc"]
    for p in NETWORK_PATHS:
        if os.path.exists(p):
            argv += ["--ro-bind", p, p]
    argv += ["--dir", HOME, "--chdir", HOME, claude, "-p", "--model", MODEL, *LOCKED_DOWN, "--system-prompt", system]
    # The token travels in the environment, not argv: /proc/<pid>/environ is private to the
    # user, the command line is not. bwrap passes this environment, and only this, through.
    env = {
        "HOME": HOME, "PATH": os.path.dirname(claude), "CLAUDE_CONFIG_DIR": HOME + "/.claude",
        "CLAUDE_CODE_OAUTH_TOKEN": token, "DISABLE_TELEMETRY": "1", "DISABLE_AUTOUPDATER": "1",
        "DISABLE_ERROR_REPORTING": "1", "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC": "1",
    }
    with ONE_AT_A_TIME, tempfile.TemporaryFile("w+") as errf:
        proc = subprocess.Popen(argv, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=errf, env=env, text=True)
        init = result = None
        try:
            assert proc.stdin and proc.stdout
            proc.stdin.write(prompt)
            proc.stdin.close()
            timer = threading.Timer(TIMEOUT, proc.kill)
            timer.start()
            try:
                for line in proc.stdout:
                    try:
                        ev = json.loads(line)
                    except ValueError:
                        continue
                    if ev.get("type") == "system" and ev.get("subtype") == "init":
                        init = ev
                        bad = violations(ev)
                        if bad:
                            proc.kill()
                            raise Refused("o CLI começou com o que não pode ter: " + ", ".join(bad))
                    elif ev.get("type") == "result":
                        result = ev
            finally:
                timer.cancel()
            proc.wait(timeout=5)
        finally:
            if proc.poll() is None:
                proc.kill()
        if init is None:
            errf.seek(0)
            err = errf.read()[-400:]
            raise Refused("o CLI não mandou o relatório de início: " + err.strip())
        if result is None:
            raise Refused("o CLI terminou sem resposta (tempo esgotado?)")
        if result.get("is_error"):
            raise Refused("o CLI respondeu com erro: " + str(result.get("result", ""))[:300])
        return str(result.get("result") or "")


class Handler(BaseHTTPRequestHandler):
    server_version = "ofin-ask"

    def _send(self, code: int, body: dict) -> None:
        data = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self) -> None:
        if self.client_address[0] not in ALLOW:
            self._send(403, {"error": "origem não permitida"})
            return
        if self.path == "/healthz":
            self._send(200, {"ok": True, "token": TOKEN_FILE.is_file()})
        else:
            self._send(404, {"error": "não existe"})

    def do_POST(self) -> None:
        if self.client_address[0] not in ALLOW:
            self._send(403, {"error": "origem não permitida"})
            return
        if self.path != "/ask":
            self._send(404, {"error": "não existe"})
            return
        n = int(self.headers.get("Content-Length") or 0)
        if not 0 < n <= MAX_BODY:
            self._send(413, {"error": "pedido grande demais"})
            return
        try:
            body = json.loads(self.rfile.read(n))
            system, prompt = body["system"], body["prompt"]
            if not isinstance(system, str) or not isinstance(prompt, str):
                raise ValueError
        except (ValueError, KeyError, TypeError):
            self._send(400, {"error": "esperava {system, prompt}"})
            return
        try:
            self._send(200, {"text": run_claude(system, prompt)})
        except Refused as e:
            self._send(503, {"error": str(e)})

    def log_message(self, format: str, *args) -> None:  # noqa: A002 (the base class names it so)
        sys.stderr.write("%s %s\n" % (self.client_address[0], format % args))


def main() -> None:
    ThreadingHTTPServer((BIND, PORT), Handler).serve_forever()


if __name__ == "__main__":
    main()
