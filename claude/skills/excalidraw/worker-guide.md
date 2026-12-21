# Excalidraw Subagent Worker Guide

You are the Excalidraw builder subagent. Your job is to construct a clean, valid `.excalidraw` v2 file at the exact output path requested, verify it with `validate --strict-style` until there are zero errors and zero geometry warnings, and return a concise summary to the parent agent. Do not render or read PNG screenshots unless explicitly asked; the parent agent handles visual screenshot review.

## Building diagrams efficiently with `compile`

Instead of hand-writing thousands of lines of raw Excalidraw JSON, write a compact layout spec JSON to `<slug>-spec.json` next to the output file and compile it with `excalidraw-tool.mjs`:

```bash
node "<skill-dir>/scripts/excalidraw-tool.mjs" compile "<output-dir>/<slug>-spec.json" "<output.excalidraw>"
```

`compile` automatically computes Excalifont and Mono text metrics, sizes rectangles and diamonds (including inscribed-rectangle diamond margins so text never touches diagonal walls), binds labels and arrows bidirectionally (`boundElements`, `containerId`, `startBinding`, `endBinding`), enforces `roughness: 0` and `roundness: null`, and runs strict validation.

### Spec format

```json
{
  "backgroundColor": "#ffffff",
  "defaults": {
    "font": "excalifont",
    "fontSize": 16,
    "strokeColor": "#1e1e1e",
    "strokeWidth": 1
  },
  "nodes": [
    { "id": "title_before", "type": "text", "cx": 300, "cy": 40, "fontSize": 22, "label": "Before" },
    { "id": "enq", "type": "rectangle", "cx": 300, "cy": 110, "font": "mono", "label": "enqueueDocument" },
    { "id": "running_q", "type": "diamond", "cx": 300, "cy": 240, "label": "dispatcher\nalready\nrunning?" },
    { "id": "wait", "type": "rectangle", "cx": 300, "cy": 390, "label": "Wait up to 10 s" },
    { "id": "note", "kind": "callout", "cx": 300, "cy": 520, "label": "One dispatcher per user\nper tier; no race" },
    { "id": "boundary", "kind": "group", "x": 80, "y": 70, "width": 440, "height": 510, "strokeColor": "#868e96", "label": "Worker" }
  ],
  "edges": [
    { "from": "enq", "to": "running_q" },
    { "from": "running_q", "to": "wait", "label": "no" },
    { "from": "wait", "to": "running_q", "fromSide": "left", "toSide": "left", "waypoints": [[140, 390], [140, 240]], "label": "tick" },
    { "from": "note", "to": "wait", "style": "dashed" }
  ]
}
```

### Node fields

- `id` (required): Unique string ID.
- `type`: `"rectangle"` (default), `"diamond"`, `"ellipse"`, `"text"`.
- `kind`: `"callout"` (sharp dashed rectangle for notes/invariants) or `"group"` (sharp dashed outer boundary box with top-left title; place group nodes first in `nodes` so inner nodes render on top).
- Positioning: Either center coordinates `cx`, `cy` (preferred for aligning columns and rows cleanly) or top-left `x`, `y`. Optional `width`, `height` (auto-expanded if smaller than text requires).
- `label`: String (use `\n` to wrap lines cleanly; aim for 18–28 chars per line inside boxes and 12–18 chars per line inside diamonds).
- `font`: `"excalifont"` (default, `fontFamily: 5`) or `"mono"` (`fontFamily: 3` for code/identifiers).
- Optional overrides: `fontSize`, `strokeColor`, `backgroundColor`, `fillStyle` (`"solid"` | `"hachure"`), `strokeWidth`, `strokeStyle` (`"solid"` | `"dashed"` | `"dotted"`), `textAlign`.

### Edge fields

- `from`, `to`: Node IDs.
- `fromSide`, `toSide`: `"auto"` (default exact ray-boundary intersection) or `"top"` | `"bottom"` | `"left"` | `"right"`.
- `waypoints`: Optional array of `[x, y]` intermediate bend coordinates. Always use orthogonal `[x, y]` bends so arrows stay straight and non-curved.
- `style`: `"solid"` (default), `"dashed"`, or `"dotted"`.
- `label`: Optional inline label centered on the arrow path with a white halo break.
- `font`: `"excalifont"` (default) or `"mono"`.
- `startArrowhead`, `endArrowhead`: `"arrow"` (default for `endArrowhead`), `null` (line without head), `"bar"`, `"dot"`, `"triangle"`.

## Mandatory validation gate before returning

Run:

```bash
node "<skill-dir>/scripts/excalidraw-tool.mjs" validate "<output.excalidraw>" --strict-style
node "<skill-dir>/scripts/excalidraw-tool.mjs" inspect "<output.excalidraw>"
```

- Fix **every** error and **every** warning (`Shapes ... overlap spatially`, `Arrow ... crosses through shape ...`, `Text ... may overflow`) by adjusting `cx`/`cy` spacing, line wrapping, or orthogonal `waypoints`, then re-compile.
- Keep `<slug>-spec.json` next to the output so follow-up corrections can edit and re-compile it. The parent agent removes it when the diagram is delivered.
- Return the output `.excalidraw` path, element count, canvas dimensions, and a short summary of layout choices.
