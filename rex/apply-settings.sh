#!/usr/bin/env bash
# Rex keeps themes and terminal settings in the app's preferences, not in init.lua,
# so this replays them through the app's actions.
# Needs Rex open with Settings > General > Remote Control turned on.
set -euo pipefail

REX_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

CLIENT="${REX_CLIENT:-$(rex client ls --json | jq -r '[.clients[] | select(.info.kind == "app")][0].client_id // empty')}"
if [ -z "$CLIENT" ]; then
  echo "No running Rex app found. Open Rex and run this again." >&2
  exit 1
fi

setting() {
  rex -C "$CLIENT" do "$@" >/dev/null
}

# Same themes as ghostty/config (dark:atom, light:Ayu Light)
setting client.theme.import path="$REX_DIR/themes/Atom"
setting client.theme.import path="$REX_DIR/themes/Ayu Light"
setting client.setting.themes.dark.palette value="Atom"
setting client.setting.themes.light.palette value="Ayu Light"
setting client.setting.interface.appearance.scheme value=auto

setting client.setting.terminal.typography.font value="SFMono Nerd Font"
setting client.setting.terminal.typography.size value=14
setting client.setting.terminal.cursor.style value=bar
setting client.setting.terminal.cursor.blink value=off
setting client.setting.terminal.selection.copy_on_select value=true

setting client.setting.interface.pane_padding.horizontal value=4
setting client.setting.interface.pane_padding.vertical value=4
# Percent, same as ghostty's unfocused-split-opacity = 0.75
setting client.setting.interface.inactive_panes.content_opacity value=75

echo "Applied Rex settings to $CLIENT"
