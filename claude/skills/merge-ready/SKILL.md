---
name: merge-ready
description: Get this worktree's PR ready to merge (sync from main, fix conflicts, review threads and CI), check whether it is ready, or tidy up after I merged it. Use on "ready to merge?", "can we merge this?", "main moved", "sync from main", "merge main in", "fix the conflicts", "get this ready to merge", "babysit this", "merged", "X is merged"
argument-hint: "[check|sync|merged] [pr-number]"
---

# Merge ready

Three modes. Pick from `$ARGUMENTS`, else from what I said. Never merge yourself, as I squash & merge in the GitHub UI.

- "ready to merge?" → `check`: tells me whether it's ready
- "main moved", "get this ready", "babysit this", or no hint at all → `sync`: gets it ready
- "merged" → `merged`: tidies up afterwards

Work in the issue's worktree (`git -C <worktree>` if you're in the bork container dir). The PR is the one given, else the one for the current branch (`gh pr view --json number`), else the bork issue's linked PR (`bork issue show $BORK_ISSUE_ID`).

## check

1. `git fetch origin`. If the branch is behind `origin/main`, merge it in (never rebase), resolve conflicts, and run the repo's lint/typecheck/tests for what changed. Ask before pushing
2. `gh pr checks <n>` and `gh pr view <n> --json mergeable,mergeStateStatus,reviewDecision,isDraft`, plus unresolved review threads
3. Reply in one line: **ready**, or **not ready** with only the blocking items (failing check, conflict, unresolved thread, still draft)

## sync

If I ask for this, you can push to the PR and reply on its review threads without asking again.

1. `git fetch origin`, then merge `origin/main` (or the PR's base branch) into the branch, never rebase. Resolve conflicts and run lint, typecheck and the tests for what changed
2. If the PR is in a merge queue, stop and tell me instead of pushing. Otherwise push (plain push, never force)
3. Go through unresolved review threads: fix the realistic ones, reply and resolve, and leave questions for me open
4. Watch CI with `gh pr checks <n> --watch` in a background command. Fix failures that come from this change. Rerun a flaky or infra failure once, then tell me
5. Only for "babysit": repeat 1-4 when main moves or new comments arrive, until the PR is merged
6. Report in one line: conflicts resolved (which files), threads left open, CI state

## merged

1. Confirm `gh pr view <n> --json state` is `MERGED`. If not, say so and stop
2. Update `main/`: `git -C <container>/main pull --ff-only`. If `main/` has uncommitted changes, list them and stop instead of stashing or resetting
3. `bork issue move <id> done` (never archive). If other bork issues are linked to this one, tell me which ones were waiting on it
4. Confirm in one line
