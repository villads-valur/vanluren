---
name: deslop
description: Rewrite text so it reads like I wrote it, by cutting AI slop, semicolons, em-dashes and padding. Use on "deslop this", "this sounds like AI", "make this sound like me", "cut this down", or before I share something an agent wrote.
argument-hint: "[text | file path | pr-number]"
allowed-tools: Read, Grep, Edit, Bash(git diff:*), Bash(gh pr view:*)
---

# Deslop

Rewrite text in my voice. The rules live in `~/.claude/rules/writing-style.md`, so re-read that file first and apply all of it, including the section for the channel the text is going to (Slack, PR review, doc).

## What to work on

From `$ARGUMENTS`:

- Pasted text: rewrite that
- A file path: rewrite the prose in that file
- A PR number or URL: read the description with `gh pr view <n> --json title,body`, then hand over to the `tidy-pr` skill, which also knows the PR format
- Nothing: the last draft you wrote for me in this conversation. If there's no clear draft, ask which text I mean

## Passes

1. **Point first**: find the one thing the reader needs and put it in the first line. If you can't find it, ask me instead of guessing
2. **Cut**: drop everything in the "AI slop" list, sentences that repeat an earlier one, and context the reader already has. Aim to lose a third
3. **Length**: shorter is better, less with more is better, keep the sentences and entire thing short and sweet.
4. **Punctuation**: no em-dashes and no semicolons. Split the sentence, or join with a comma, "so", "and" or "but". A colon is fine before a list or an explanation
5. **Words**: plain words over jargon and internal names, British spelling, honest hedges ("I think", "AFAIK") where I'm not sure
6. **Shape**: undo formatting for show. Bold lead-ins, headings on short answers, groups of three and tables in text for people all go

Then check the result against the five questions at the end of "Slop grenades" in the writing style rules.

## Don't

- Change the meaning, or add facts, numbers or estimates that weren't there. If something is unclear, keep it and flag it
- Touch code blocks, inline code, commands, quotes from other people, links or names
- Polish it into something formal. Short and a bit rough beats smooth
- Say more than is needed, if you want to add points ask me before

## Mechanical check

For a file, list what's left before you finish:

```bash
grep -n '—\|;' <file>
```

Each hit is either in code or a quote, or it gets fixed.

## Output

- Pasted text or a draft: the rewritten text in a code block so I can copy it, then one line on what you cut. No before/after walkthrough
- A file: edit it in place, then one line on what changed. If the file isn't tracked by git, show me the rewrite instead of editing
- If the text was already fine, say so and change nothing
