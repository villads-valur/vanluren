---
name: excalidraw
description: Generate, view or edit a local .excalidraw diagram, checking it visually from rendered screenshots. Use on "/excalidraw", "draw an excalidraw", "make an excalidraw flow", "diagram this", a Before vs After diagram of a proposed change, or when I attach, link or name a .excalidraw file to look at, explain, clean up or update
argument-hint: "[what to draw | path/to/file.excalidraw]"
allowed-tools: Read, Grep, Glob, Agent, SendMessage, Bash(node:*), Bash(mkdir:*)
---

# Excalidraw

You are the visual director. A subagent reads and writes the `.excalidraw` JSON, and you render screenshots, look at them and send corrections back.

`<skill-dir>` is the directory containing this file. The tool is `<skill-dir>/scripts/excalidraw-tool.mjs` (`render`, `inspect`, `validate`, `fix-bindings`, `compile`). It needs `node` and one local rasteriser: `sharp` in a nearby `package.json`, `rsvg-convert`, `resvg`, Chrome or macOS `qlmanage`.

## Rules

- Everything runs locally through the tool. No MCP server, rendering service, excalidraw.com upload, share link or collaboration room
- Never read, write or edit `.excalidraw` JSON yourself, as it floods the context. Render a PNG and `Read` that. All JSON work goes to a `general-purpose` subagent
- Locked style: crisp lines (`roughness: 0`), sharp corners and straight or orthogonal arrows (`roundness: null`), and two fonts only, Excalifont (`fontFamily: 5`) and JetBrains Mono (`fontFamily: 3`). See [style-guide.md](style-guide.md)
- Don't commit diagrams or previews unless I ask for one in a tracked path

## Paths

Pick a descriptive kebab-case `<slug>`. If I named a target path, write the `.excalidraw` there. Otherwise write to `/tmp/excalidraw/<slug>.excalidraw`. Previews always go to `/tmp/excalidraw/<slug>.png`.

Render with:

```bash
node "<skill-dir>/scripts/excalidraw-tool.mjs" render "<file.excalidraw>" "<preview.png>"
```

## Generate a new diagram

1. Read the code, plan or conversation until every node, decision and transition is right
2. Read [style-guide.md](style-guide.md) and pick the form:
   - Flow, state machine or lifecycle: a vertical spine of rectangles (steps) and diamonds (questions), branch labels on the arrows, dashed arrows for async signals, dashed rectangles for callouts
   - Proposed change or plan: `Before` on the left and `After` on the right on one canvas, with matching steps on the same row
   - System or component architecture: grouped rectangles inside dashed boundary boxes, with explicit request and data-flow arrows
3. Read [worker-guide.md](worker-guide.md). Start a `general-purpose` agent with:
   - The output path and the absolute path to the tool
   - The full structure: every node, label, font (mono for code identifiers), branch, sync or async edge, callout and the Before/After columns
   - The contents of `style-guide.md` and `worker-guide.md` (the subagent starts with no context)
   - The instruction to compile and run `validate --strict-style` to zero errors and zero overlap or crossing warnings before returning
4. Review the result (see below)

## View or edit an existing file

1. Render it to `/tmp/excalidraw/<slug>-before.png` and `Read` the PNG before anything else
2. View, explain or review only: answer from the screenshot, checking the code when the question is about accuracy. If text is too small to read, have a subagent run `inspect` and report the labels
3. Edit:
   - Update the file in place when I asked to edit a file in the repo. Write `/tmp/excalidraw/<slug>-updated.excalidraw` when the input was an attachment or a reference, or when keeping the original is safer
   - Read [editor-guide.md](editor-guide.md). Start a `general-purpose` agent with the input and output paths, the tool path, the path to the before screenshot (for it to `Read`), the exact changes, the contents of `editor-guide.md`, and whether to leave untouched elements as they are or normalise the whole file to the locked style
4. Review the result (see below)

## Review the result

Render the output and `Read` the PNG. Check:

- Is it accurate against the code, flow or requested change?
- Are lines crisp, corners sharp and fonts right?
- Do boxes overlap, labels clip, arrows detach or cut across unrelated boxes?
- Does every branch label sit on its arrow without touching another shape?

If not, send the same subagent concrete layout feedback with `SendMessage` (what is wrong, where, and the screenshot path), then render and check again. At most three rounds. Tell me what is still off after that.

## Deliver

- The absolute path to the `.excalidraw` file and to the preview PNG
- One or two lines on what the diagram shows, or what changed
- Remove the `<slug>-spec.json` the subagent left next to the output
