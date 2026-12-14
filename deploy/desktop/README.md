# ofin-ask

The desktop end of Pergunte. ofin on the VPS posts `{"system", "prompt"}` to
`http://<desktop tailnet IP>:6692/ask`; this runs `claude -p` once and answers `{"text"}`.

The model can only read its prompt and write text. Two walls, as in Chess Lens (ADR-040):

- the CLI starts with no tools, no MCP servers, no skills or slash commands, no hooks and no
  session files, and its startup report is checked on every call: anything it says it was given
  kills the call before its output is used;
- it runs under bubblewrap with an empty home, private `/tmp` and `/run`, the Nix store
  read-only and only the files DNS and TLS need. No `/home/m`, no repo, no other secret.

`--bare` is not used because it makes the CLI ignore OAuth tokens; the empty home is what keeps
`CLAUDE.md`, plugins and hooks out instead. Requests are served one at a time, only from
`OFIN_ASK_ALLOW` (localhost and the VPS's tailnet address).

## Install

```sh
deploy/desktop/set-token.sh   # once: `claude setup-token`, then paste the token
deploy/desktop/install.sh     # builds, installs the user unit, starts it
```

The token is stored only in `~/.config/ofin-ask/token` (mode 0600). It is its own long-lived
token, so the sandbox never sees your `~/.claude` login. The mandragora repo opens port 6692 on
`tailscale0` and sets `OFIN_ASK_URL` in the VPS compose; nothing else of this runs there.

Check it: `curl -s localhost:6692/healthz` answers `{"ok": true, "token": true}`.
