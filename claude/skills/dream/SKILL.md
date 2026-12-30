---
name: dream
description: Review my recent Claude Code transcripts and propose improvements to my rules, skills, settings and memory. `run` writes a report (daily via launchd), `apply` walks me through it
argument-hint: "run [digest-file] | apply [report-date]"
disable-model-invocation: true
---

# Dream

Learn from how I actually used Claude since the last dream, and turn that into concrete, small improvements to my setup. You only ever propose in `run`. Changes happen in `apply`, with me.

- Dreams dir: `~/.claude/dreams/` (`<date>/digest.md`, `<date>/report.md`). Not in any repo, keep it that way
- Latest report: !`find ~/.claude/dreams -name 'report*.md' 2>/dev/null | sort | tail -1 | grep . || echo none`

Parse `$ARGUMENTS`: `run` or `apply`. With neither, `apply` if any report still has `Status: open` findings, else `run`.

Never overwrite a report: if `<date>/report.md` exists, write `report-2.md`, `report-3.md`, ….

## The public-repo rule

My rules, skills, `CLAUDE.md` and `settings.json` are symlinks into a **public** dotfiles repo (`~/.claude/rules/`, `~/.claude/CLAUDE.md`, `~/.claude/settings.json`, `~/.claude/skills/<name>/`). Every finding gets one target:

- `dotfiles`: a generic change to those files. It must make sense without the session it came from: no employer, client, colleague or customer names, no internal URLs, repo/service names, ticket IDs, hostnames, paths under work projects, and no quotes from work sessions. If it can't be phrased generically, it isn't `dotfiles`
- `local`: anything specific to one project. Goes to that project's `CLAUDE.local.md` (in the project root, untracked) or its memory folder `~/.claude/projects/<project-dir>/memory/`. Never to the symlinked paths above
- `memory`: tidying an existing memory folder (merge, fix, delete). Local by nature
- `tool`: the cause is in a tool I maintain myself (e.g. bork). Fix it there with an issue in that project, instead of adding a rule, skill or hook here that works around it

A finding seen **only** in `work` sessions is `local` or `memory`, never `dotfiles`, unless the same pattern also shows up in a `personal` session. Work sessions can contain customer data: never copy their content into the report beyond what a finding needs, and never more than a short paraphrase.

The one exception is `writing` findings (below): how I want text written is about me, not the work, so a pattern seen only in work sessions can still be `dotfiles`. The finding and the rule may name the kind of correction ("too verbose"), never the text it was about.

## run

1. **Digest**: use the file given in `$ARGUMENTS`, else run `${CLAUDE_SKILL_DIR}/extract.sh` and use the path it prints. Each `##` section is one session, with only what happened since the last run (`started` can be weeks ago): `personal`/`work`, cwd, title, then my prompts (`you:`), slash commands (`cmd:`), `INTERRUPT`, `REJECTED` tool calls, `PERMISSION PROMPT`s, tool `ERROR`s and tool counts
2. **Current setup**: read `~/.claude/CLAUDE.md`, `~/.claude/rules/*.md`, the `description` of each `~/.claude/skills/*/SKILL.md`, `~/.claude/settings.json` (permissions), every `~/.claude/projects/*/memory/MEMORY.md`, and the last 3 reports (don't re-propose something I rejected unless the evidence is new)
3. **Look for** (signal over volume: one occurrence is an anecdote, two or more is a pattern):
   - **Corrections**: I said no, redirected, repeated myself, or interrupted. What rule would have prevented it?
   - **Broken rules**: a rule exists but Claude didn't follow it. Propose a sharper wording, moving it to a skill, or enforcing it in settings/hooks
   - **Dead weight**: rules that never mattered, skills never used, duplicated instructions between files
   - **Skill candidates**: prompts I typed more than once that a skill or argument would replace
   - **Friction**: repeated tool errors with the same cause (missing tool, wrong path, a skill that breaks in the bork container dir), permission prompts worth allowlisting, approvals that were always "yes"
   - **Memory**: duplicates, contradictions, stale facts, relative dates, memories that belong in rules instead
   - **Writing**: I corrected text an agent wrote for me (a reply, PR, ticket, commit, Slack draft, doc) the same way two or more times, e.g. "too verbose", "full of jargon", "assumes I know X", "sounds like AI". Propose a rule for `~/.claude/rules/writing-style.md` (target `dotfiles`, kind `writing`):
     - One bullet that names the pattern and the fix: "Don't X, do Y", e.g. "Don't assume the reader knows the codebase, say what a term means the first time you use it"
     - Check the existing bullets first. If one already covers it, propose sharper wording for that bullet (kind `broken-rule`) instead of a new one
     - Any example in the rule is invented and generic. Nothing from the corrected text: no names, products, projects, tickets or phrases from a work session
     - Evidence is the count and the kind of correction ("3 × asked to cut length, in 2 sessions"), plus a short quote only from `personal` sessions
4. **Output the report** in the format below. At most 10 findings, ranked by how much friction they'd remove. Write `nothing worth changing` rather than padding. Don't change any file in `run`
   - Headless (the daily `run.sh`, which has no write access): your final message is the report and nothing else. `run.sh` saves it to `<date>/report.md` next to the digest
   - Interactive: write it to `<date>/report.md` next to the digest and print the path and finding count
5. **Backlog**: count the `- Status: open` lines across all reports. Above 20, add at most 3 new findings, and start the report with an "Apply first" list of the 5 open ones that would remove the most friction (date, number, one line why)

### Explaining a finding

I read these days later, with no memory of the sessions. Every finding has to make sense by itself, in plain words, before I see a diff:

- **Problem**: what happens today, told as a small story. Say what the skill, hook or file does before saying what's wrong with it
- **Why fix it**: what it costs me, and how often
- **Fix**: what will be different for me afterwards, then how it's done
- **Catch**: what gets worse or could go wrong. Leave it out if there's nothing

One or two short sentences each. No finding numbers, function names or rule names in place of an explanation.

Bad: "The guard blocks rename-then-push (20 ×). Treat a named branch as an explicit refspec."

Good:

- Problem: a hook checks every shell command and blocks pushes from branches with an internal name. Agents rename the branch and push in one command, but the hook looks before the rename has happened, so it blocks them for following the rule
- Why fix it: it happened in 20 sessions, and each time the agent had to start over
- Fix: renaming and pushing in one command works. The hook checks the new name instead of the old one

### Report format

```markdown
# Dream <date>

<sessions> sessions (<personal> personal, <work> work). <one line on the overall pattern>

## 1. <short title that says what gets better>

- Problem: <what happens today>
- Why fix it: <what it costs me, and how often>
- Fix: <what's different for me, then how>
- Catch: <the downside, if any>
- Target: dotfiles | local (<project>) | memory (<project>) | tool (<project>)
- Kind: correction | broken-rule | dead-weight | skill | friction | memory | writing
- Evidence: <count> × in <sessions or projects>, <short paraphrase or, for personal sessions only, a short quote>
- Change: <file>

  ```diff
  <proposed diff>
  ```

- Status: open
```

## apply

1. With a date, open that report. Without one, collect the `Status: open` findings from all reports (`grep -n '^- Status: open' ~/.claude/dreams/*/report*.md`). Close the ones a later report calls superseded or covered, after showing me the list. Then take the latest report's "Apply first" list, then the rest newest first, at most 10 per sitting. Check each diff against the current file, as older ones may no longer fit
2. Go through them in small batches (at most 4). First explain each one as Problem / Why fix it / Fix / Catch (see "Explaining a finding"), and rewrite older findings that aren't written that way. Show the diff only if I ask or the exact wording is what I'm deciding on. Then ask accept / edit / reject / skip (AskUserQuestion, where each question says what the problem is and what will change). Write the answer back to `Status:` (`accepted`, `rejected: <reason>`, `skipped`)
3. Apply accepted ones:
   - `memory` and `local`: edit the files directly
   - `tool`: start an issue in that project (`bork issue start "Title" --project <name> --prompt "..."`) with the problem, the evidence and the wanted result
   - `dotfiles`: re-check the diff against the public-repo rule first. If anything work-related slipped in, rewrite it generically or drop it and tell me. For `writing` rules, also check that every example is invented. Then, in the dotfiles bork project (`~/code/personal/vanluren`), create an issue (`bork issue create "Dream <date>"`) and its worktree (`bork worktree <id> dream-<date>`), make all accepted `dotfiles` changes there (never in `main/`), commit, and ask before pushing or opening the PR
4. Summarise: applied, rejected, left open
