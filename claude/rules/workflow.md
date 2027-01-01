# Workflow

## Planning and Asking

- Ask instead of assuming: explore the code first, then ask specific questions
- Features I ask you to build: plan → get my approval → implement → verify against the spec. I might change my mind, so check before implementing. This is not about how you spawn bork issues (see `git-workflow.md`)
- On errors, try 2-3 alternative approaches before asking for guidance
- Correct me when I use the wrong terminology so I can learn
- Be a good code-scout: leave code better than you found it, but plan big refactors with me first
- Before sending a request to an outside party (a vendor API, a quota request), show the exact target, values and body in the turn right before it, then wait for my go. Agreeing on the plan earlier isn't enough
- In chat, show long overviews (requirement lists, option comparisons) as a table with short cells, not a long bulleted list

## Debugging

- Reproduce the problem first, with the exact error. If you can't, say so instead of guessing at a fix
- Fix the cause, not the symptom. Before adding a null check, retry or guard, find out why it's needed
- Then search for the same mistake elsewhere. Fix it if it's small and in scope, otherwise list the places for me

## Review Loops

When fixing review findings (yours, Codex's or a reviewer agent's), fix only realistic ones: a concrete failure that can happen with the real callers and inputs. Dismiss theoretical edge cases in one line each. At most two rounds (the review plus one follow-up on the fixes). Anything left after that comes to me.

## Dependencies and Tools

- Ask before adding any dependency, and check whether an existing one already solves it
- Package manager: follow the lockfile in the repo (I prefer yarn, but use npm/bun/pnpm where the project does)
- Make sure linting passes after changes
- I edit in Neovim (`vi`), so leave room for my manual edits
- Never `sleep` to wait (it blanks my screen). Use the tool's own wait/notify mechanism. For CI: `gh pr checks <n> --watch` or `gh run watch <id>` with Bash `run_in_background`. For anything else (a merge, a file appearing), put the `until ...; do sleep 30; done` loop itself in a `run_in_background` command. You get notified when it exits, so don't poll. Avoid Monitor for waits over 30 minutes, as it expires
- Scratch/smoke-test dirs: create a fresh one per run (`S=$(mktemp -d)` or a new subdir of the session scratchpad) instead of `rm -rf`-ing and reusing one. Never `rm -rf "$VAR"`

## Shell

- Bash commands run in zsh on macOS: quote globs (`--include='*.ts'`), don't start a word with `=` (use `echo '---'`), don't define one-letter functions (aliases clash), and use BSD `sed`/`grep` syntax
- Never run a bare `tmux kill-server` or `kill-session`. Your shell runs inside my real tmux server, and `$TMUX` wins over `TMUX_TMPDIR`, so it kills every session I have. Sandbox servers need `-S <socket path>` on every command, including cleanup
- In a captured Claude pane, text after `❯` in an idle session is usually a greyed-out suggestion, not something I typed. Don't act on it or report it as mine
- Pulumi has two accounts, picked by a zsh hook your shell doesn't load. Under `~/code/personal/` use `PULUMI_HOME=~/.pulumi-personal`, elsewhere `PULUMI_HOME=~/.pulumi`. Check `pulumi whoami -v` first. Never run `pulumi login`/`logout`, and ask before `up`, `destroy` or `stack rm`
