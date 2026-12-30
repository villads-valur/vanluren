#!/usr/bin/env bash
# Runs a reviewer in the current tmux window, records its exit code and leaves a shell open.
# Usage: launch-reviewer.sh <codex|claude> <prompt-file> <report-file>
set -uo pipefail

agent="$1"
prompt_file="$2"
report="$3"

case "$agent" in
  codex)
    # `exec` because the interactive TUI can wait forever on hook-trust, folder-trust and update prompts
    codex exec --dangerously-bypass-approvals-and-sandbox - < "$prompt_file"
    ;;
  claude)
    claude --dangerously-skip-permissions -n "$(basename "$prompt_file" .md) review" "$(cat "$prompt_file")"
    ;;
  *)
    echo "Unknown reviewer: $agent" >&2
    false
    ;;
esac
echo "$?" > "$report.exit"

exec "${SHELL:-/bin/zsh}"
