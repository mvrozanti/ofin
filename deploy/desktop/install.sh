#!/usr/bin/env bash
# Builds ofin-ask, installs its user unit and (re)starts it. Run from the main checkout after a
# merge that touched deploy/desktop/, and once after set-token.sh.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
config="${XDG_CONFIG_HOME:-$HOME/.config}"
runtime="${XDG_STATE_HOME:-$HOME/.local/state}/ofin/runtime"
units="$config/systemd/user"

mkdir -p "$runtime" "$units"
nix build "path:$here#default" --out-link "$runtime/ofin-ask"
install -m 0644 "$here/systemd/ofin-ask.service" "$units/"
systemctl --user daemon-reload
systemctl --user enable ofin-ask.service
systemctl --user restart ofin-ask.service
systemctl --user is-active ofin-ask.service
if [ ! -s "$config/ofin-ask/token" ]; then
  echo "install: no token yet; run $here/set-token.sh so Pergunte can reach Claude" >&2
fi
