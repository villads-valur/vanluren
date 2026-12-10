# vanluren dotfiles

Personal dotfiles focused on a fast terminal + Neovim workflow.

## What is in here

- `zsh/` - Zsh config (aliases, functions, variables, plugins, `p10k`)
- `nvim/` - Neovim config (LazyVim-based). See `nvim/README.md`
- `ghostty/` - Ghostty terminal config
- `rex/` - Rex terminal multiplexer keys (`init.lua`) and themes. Rex keeps themes and fonts in app settings, so run `rex/apply-settings.sh` once with Rex open and Remote Control on (Settings > General)
- `lazygit/` - Lazygit config
- `tuicr/` - tuicr (terminal code review) config
- `claude/` - Claude Code rules, skills and settings. See `claude/README.md`
- `opencode/` - OpenCode config/plugins. See `opencode/README.md`
- `codex/` - Generates Codex's global `AGENTS.md` from the Claude rules. See `codex/README.md`

## How I use it

I keep this repo checked out and symlink the bits I want into place (mostly under `~/.config` and `~/.claude`).

## Fresh Mac

```sh
git clone https://github.com/villads-valur/vanluren.git ~/code/personal/vanluren/main
~/code/personal/vanluren/main/bootstrap.sh
```

The first `git` call prompts to install the Xcode Command Line Tools. `bootstrap.sh` installs Homebrew and the `Brewfile`, sets up GitHub auth + an SSH key, installs Node (nvm) and Rust, links the configs into place, builds `bork`, logs in to the `linear` CLI (it asks for a [personal API key](https://linear.app/settings/account/security), stored in the Keychain) and syncs Neovim plugins. It is safe to re-run: any real files it replaces are moved to `~/.dotfiles-backup/<timestamp>/`.

## Notes

- This is intentionally personal and opinionated, so expect machine-specific paths and preferences.
- Each folder is usable on its own.
