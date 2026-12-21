# Editing a diagram

Inspect and change the `.excalidraw` file as asked. Don't render or read screenshots unless told to, the parent agent does that. New or restyled elements follow the style guide.

## 1. Inspect

```bash
node "<tool>" inspect "<input.excalidraw>"
```

This lists the canvas bounds, every shape (`[id] type @ (x, y) wxh label=...`), standalone text and every arrow (`[id] from -> to`). Use it before opening the JSON.

## 2. Change

For a targeted change, write a small Node script (or edit the JSON directly in a tiny file) that keeps untouched elements' `id`, position, size and bindings, then run:

```bash
node "<tool>" fix-bindings "<output.excalidraw>"
```

`fix-bindings` computes `boundElements`, label sizes and centred positions. Add `--strict-style` to normalise the whole diagram to the style guide.

For a full restructure, or to turn a flow into Before vs After, rebuild it: turn the `inspect` output into a spec (format in `worker-guide.md`) and run `compile`.

When editing JSON directly:

- Delete: remove the element, its bound text (`containerId === shape.id`) and any arrows that reference it, or set `"isDeleted": true` on the element and its text
- Add a labelled shape: the shape (`id: "<shapeId>"`) plus a text element (`id: "<shapeId>__label"`, `containerId: "<shapeId>"`, `fontSize: 16`, `textAlign: "center"`, `verticalAlign: "middle"`)
- Diamonds: `width >= (textWidth + 22) * 1.88` and `height >= (textHeight + 20) * 1.98`, so text stays clear of the diagonal walls
- Add an arrow: `x`, `y` at the start point, `points: [[0, 0], ...bends, [endX - startX, endY - startY]]`, `endArrowhead: "arrow"`, and `startBinding` / `endBinding` of the form `{ elementId, mode: "orbit", fixedPoint: [fx, fy] }`

## 3. Validate

```bash
node "<tool>" validate "<output.excalidraw>"
```

Add `--strict-style` when the whole file should follow the style guide. Fix all errors and any overlap, text-overflow or arrow-through-shape warning you caused.

Return the output path and a short list of what changed.
