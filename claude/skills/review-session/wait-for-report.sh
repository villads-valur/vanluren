#!/usr/bin/env bash
# Blocks until a reviewer finishes or looks stuck, then prints what happened and exits.
# Run it in the background (Bash run_in_background) so the calling agent is notified on exit.
# Usage: wait-for-report.sh <tmux-session> <window-name> <report-file> [stall-seconds]
set -uo pipefail

session="$1"
window="$2"
report="$3"
stall_after="${4:-180}"
exit_marker="$report.exit"

last_pane=""
last_change=$SECONDS

while true; do
  if [ -f "$report" ]; then
    echo "DONE: report ready at $report"
    exit 0
  fi
  if ! tmux list-windows -t "$session" -F '#W' 2>/dev/null | grep -qx "$window"; then
    echo "FAILED: window $window closed without writing $report"
    exit 1
  fi
  if [ -f "$exit_marker" ]; then
    echo "FAILED: reviewer in $window exited (code $(cat "$exit_marker")) without writing $report"
    exit 1
  fi

  pane=$(tmux capture-pane -p -t "$session:$window" 2>/dev/null)
  if [ "$pane" != "$last_pane" ]; then
    last_pane="$pane"
    last_change=$SECONDS
  elif [ $((SECONDS - last_change)) -ge "$stall_after" ]; then
    echo "STALLED: nothing changed in $window for ${stall_after}s. Last lines:"
    printf '%s\n' "$pane" | grep -v '^[[:space:]]*$' | tail -15
    exit 2
  fi
  sleep 5
done
