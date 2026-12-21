---
name: excalidraw
description: Generate, view or edit a local .excalidraw diagram, checking it visually from rendered screenshots. Use on "/excalidraw", "draw an excalidraw", "make an excalidraw flow", "diagram this", a Before vs After diagram of a proposed change, or when I attach, link or name a .excalidraw file to look at, explain, clean up or update
argument-hint: "[what to draw | path/to/file.excalidraw]"
allowed-tools: Read, Grep, Glob, Agent, SendMessage, Bash(node:*), Bash(mkdir:*)
---

# Excalidraw

A `general-purpose` subagent does all the `.excalidraw` JSON work. You render screenshots, look at them and send corrections back.

`<skill-dir>` is the directory containing this file, and `<tool>` is `<skill-dir>/scripts/excalidraw-tool.mjs`.

## Rules

- Everything runs locally through `<tool>`. Nothing is uploaded or shared
- Never read or edit `.excalidraw` JSON yourself, as it floods the context. Render a PNG and `Read` that
- Every diagram follows [style-guide.md](style-guide.md)
- Write to the path I name, otherwise to `/tmp/excalidraw/<slug>.excalidraw`. Previews go to `/tmp/excalidraw/<slug>.png`. Don't commit either unless I ask

```bash
node "<tool>" render "<file.excalidraw>" "<preview.png>"
```

## New diagram

1. Read the code, plan or conversation until every node, decision and transition is right
2. Pick the form: a vertical flow, `Before` vs `After` side by side (for a proposed change), or grouped boxes for architecture
3. Start a subagent with the output path, the full structure (every node, label, branch, async edge and callout, with code identifiers marked as mono) and the brief below, pointing it to `worker-guide.md`
4. Review

## Existing file

1. Render it and `Read` the PNG first
2. To view or explain, answer from the screenshot. If text is too small, have a subagent run `inspect` and report the labels
3. To edit, start a subagent with the input and output paths, the screenshot path, the exact changes and the brief below, pointing it to `editor-guide.md`. Edit in place when I asked to change a file in the repo, otherwise write `<slug>-updated.excalidraw` to `/tmp/excalidraw/`
4. Review

## Subagent brief

Give absolute paths, as the subagent starts with no context:

> The tool is `<tool>`. Read `<skill-dir>/style-guide.md` and `<skill-dir>/<worker|editor>-guide.md` first and follow them. Return only when `validate` is clean.

## Review

Render the output and `Read` the PNG. Check that it is accurate, that nothing overlaps or clips, and that no arrow is detached or crosses an unrelated box.

If something is off, tell the same subagent what and where with `SendMessage`, then render again. At most three rounds, then tell me what is still off.

Finish by removing the `<slug>-spec.json` the subagent left next to the output, then give the absolute paths to the `.excalidraw` and the PNG, and a line on what the diagram shows or what changed.
