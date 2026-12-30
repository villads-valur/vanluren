---
name: review
description: Review code for bugs, quality and security against my preferences, and draft review comments in my voice. Invoke when reviewing PRs, branches or changes, or when asked to "review this".
argument-hint: "[pr-number|file|branch]"
allowed-tools: Read, Grep, Glob, Bash(git:*), Bash(gh pr view:*), Bash(gh pr diff:*), Bash(gh issue view:*), Bash(bork issue show:*), Bash(yarn:*), Bash(npm run:*), Bash(pnpm:*), Bash(bun run:*)
---

# Review

## Context

- Current branch: !`git branch --show-current 2>/dev/null || echo "not a git repo: cd into the issue worktree first"`
- Default branch: !`git symbolic-ref refs/remotes/origin/HEAD --short 2>/dev/null || echo "origin/main"`
- Uncommitted changes: !`git diff HEAD --stat 2>/dev/null || echo "n/a"`
- Branch changes: !`git diff --stat origin/HEAD...HEAD 2>/dev/null | tail -1 || echo "n/a"`

## 1. Scope

- `$ARGUMENTS` is a PR number/URL: `gh pr diff <pr>`, and `gh pr view <pr> --json headRefOid,baseRefName` for the head commit
- `$ARGUMENTS` is a file/path: that file
- `$ARGUMENTS` is a branch: `git diff <default-branch>...<branch>`
- Nothing on a feature branch: the whole branch against its merge-base with the default branch, plus uncommitted changes
- Nothing on the default branch: uncommitted changes

## 2. Gather context

The diff alone hides most real bugs, so before judging anything:

- Read every changed file in full at the reviewed version (for PRs: `git show <head-sha>:<path>`, since the working tree may be on another branch)
- For every function, type or endpoint whose signature or behaviour changed, grep its callers and check they still work
- Read the repo's standards: CLAUDE.md, AGENTS.md, CONTRIBUTING.md, `.claude/rules/`. My own preferences are in `~/.claude/rules/code.md` (and `react.md` for React)
- Read the PR title and description (`gh pr view <pr> --json title,body`) and use them to guide the review: what the author says changed and why, the test plan, and any risks or open questions they call out. Each claim is something to verify, and areas the author flags as risky get the closest look
- Find the spec, using the first that exists:
  1. Issues linked in the PR body or commit messages (`#123`, `Closes #45`, Linear IDs like `ENG-123`), including comments
  2. The bork issue (`bork issue show "$BORK_ISSUE_ID"`) and its linked Linear ticket
  3. The worktree's `.claude/planning.md`
  4. Ask me. If there's no spec, skip the Spec checks and say so
- Run the repo's lint and typecheck scripts if they finish quickly (check `package.json`), and report real failures instead of guessing what tooling would catch

## 3. Check

Two axes, kept apart so passing one doesn't hide failing the other:

- **Standards**: is the code correct, safe and up to my standards?
- **Spec**: does it do what the issue asked for?

Read and apply each of these files (next to this SKILL.md) before judging the code. Together they are the checklist:

- [checks.md](checks.md): correctness, security, data, code quality, tests
- [smells.md](smells.md): code smell baseline
- [spec.md](spec.md): spec checks and PR description quality
- [examples.md](examples.md): before/after examples for the code-quality checks

**React and React Native**: if the change has significant React code, also run the `audit-react` skill on those files, without being asked. Put its findings through step 4 and into the same report (`CRITICAL`/`HIGH` → High, `MEDIUM` → Medium, the rest → Low), and leave out its separate action list.

- Significant: a new component, screen or hook, changed state, effects, data fetching or list rendering, or roughly 50 or more changed lines of component code
- Not significant: only copy, styling, renames, types, tests or moved files. Skip the audit and say so in one line

## 4. Verify each finding

Aim for the few findings that matter, not an exhaustive list. A short review I act on beats a long one I skim, and every finding costs a fix-and-re-review round (capped at two, see "Review Loops" in `~/.claude/rules/workflow.md`). Before reporting a finding:

- **State the failure**: for bugs, a concrete scenario (this input or state → this wrong result). If you can't state one, drop it or downgrade it to a `question`
- **Check it's realistic**: the scenario has to be reachable with how the code is actually called and used. Drop it if:
  - the types, validation, a caller or the framework already rules out that input or state
  - it needs a misbehaving internal caller, a hand-edited database, clock skew, a full disk or similar "what if everything breaks" conditions
  - it only matters at a scale or load this code won't see
  - it's a hypothetical future change ("if someone later passes X...")
- **When unsure** whether it can happen: keep it only if the impact would be High, and phrase it as a `question`
- **Check the line number**: re-read the file at the reviewed version and confirm the line points at the code in question (new-file line numbers, not diff positions)
- **Drop anything tooling already enforces** (lint, formatter, typecheck)

## 5. Report

Write the report exactly as described in [report.md](report.md): what the PR is trying to do, PR description notes and verdict first, then High/Medium/Low groups with `file:line`, plain description and conventional-comment drafts in my voice.
