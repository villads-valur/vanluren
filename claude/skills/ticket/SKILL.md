---
name: ticket
description: Write an issue or ticket (Linear, GitHub) in my Goal / Context / Acceptance criteria format. Use when creating or rewriting a ticket.
argument-hint: "[what the ticket is about]"
---

# Ticket

Write tickets in this format.

## Structure

```markdown
## Goal

[Clear statement of what needs to be accomplished]

## Context

[Design links, references, related tickets]
Designs: [link]
Original reference: [link]

## Acceptance criteria

- [Specific, testable requirement]
- [Specific, testable requirement]
- [Specific, testable requirement]
```

## Guidelines

- **Goal** - Single paragraph explaining the purpose
- **Context** - Links to Figma designs, related tickets, technical background
- **Acceptance criteria** - Bulleted list of specific, verifiable outcomes
  - Focus on what the user can do/see
  - Include UI details (labels, placeholders, actions)
  - Be concrete and testable
- Never mention bork issue IDs (`{project}-{n}`), worktree names or local paths, as they're internal. Link real tickets and PRs instead
- Write it in my style (`~/.claude/rules/writing-style.md`): plain words, no em-dashes or semicolons

## Process

1. Check for an existing matching ticket first to avoid duplicates
2. Draft the ticket and show it to me before creating or updating it
3. Create it in the tracker I name (ask which team/project if unclear) and share the link
