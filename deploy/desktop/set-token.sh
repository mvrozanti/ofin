#!/usr/bin/env bash
# Gives ofin-ask its own long-lived Claude token, separate from your ~/.claude login, so the
# sandbox never sees your session. `claude setup-token` opens the browser and prints the token;
# paste it at the prompt below. It is stored only in ~/.config/ofin-ask/token (mode 0600).
set -euo pipefail

dir="${XDG_CONFIG_HOME:-$HOME/.config}/ofin-ask"
mkdir -p "$dir"
chmod 700 "$dir"
claude setup-token
printf '\ncole o token que apareceu acima (começa com sk-ant-oat) e tecle Enter: '
IFS= read -rs token
echo
case "$token" in
  sk-ant-*) ;;
  *) echo "isso não parece um token do Claude; nada foi gravado" >&2; exit 1 ;;
esac
umask 077
printf '%s\n' "$token" > "$dir/token"
systemctl --user restart ofin-ask.service 2>/dev/null || true
echo "token gravado em $dir/token"
