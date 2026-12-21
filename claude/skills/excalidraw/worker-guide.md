# Building a diagram

Build the `.excalidraw` file at the requested path. Don't render or read screenshots, the parent agent does that.

Write a spec to `<slug>-spec.json` next to the output and compile it, instead of writing Excalidraw JSON by hand:

```bash
node "<tool>" compile "<slug>-spec.json" "<output.excalidraw>"
```

`compile` sizes shapes to their text, binds labels and arrows, and applies the style rules.

## Spec

```json
{
  "backgroundColor": "#ffffff",
  "defaults": { "font": "excalifont", "fontSize": 16, "strokeColor": "#1e1e1e", "strokeWidth": 1 },
  "nodes": [
    { "id": "boundary", "kind": "group", "x": 80, "y": 70, "width": 440, "height": 510, "strokeColor": "#868e96", "label": "Worker" },
    { "id": "title_before", "type": "text", "cx": 300, "cy": 40, "fontSize": 22, "label": "Before" },
    { "id": "enq", "type": "rectangle", "cx": 300, "cy": 110, "font": "mono", "label": "enqueueDocument" },
    { "id": "running_q", "type": "diamond", "cx": 300, "cy": 240, "label": "dispatcher\nalready\nrunning?" },
    { "id": "wait", "type": "rectangle", "cx": 300, "cy": 390, "label": "Wait up to 10 s" },
    { "id": "note", "kind": "callout", "cx": 300, "cy": 520, "label": "One dispatcher per user\nper tier; no race" }
  ],
  "edges": [
    { "from": "enq", "to": "running_q" },
    { "from": "running_q", "to": "wait", "label": "no" },
    { "from": "wait", "to": "running_q", "fromSide": "left", "toSide": "left", "waypoints": [[140, 390], [140, 240]], "label": "tick" },
    { "from": "note", "to": "wait", "style": "dashed" }
  ]
}
```

Nodes:

- `id` (required)
- `type`: `rectangle` (default), `diamond`, `ellipse`, `text`
- `kind`: `callout` (dashed note) or `group` (dashed boundary with a title). List groups first so inner nodes draw on top
- Position: centre `cx`, `cy` (preferred) or top-left `x`, `y`. `width` and `height` are optional and grow to fit the text
- `label`: wrap with `\n`, 18-28 characters a line in boxes and 12-18 in diamonds
- `font`: `excalifont` (default) or `mono`
- Optional: `fontSize`, `strokeColor`, `backgroundColor`, `fillStyle` (`solid`, `hachure`), `strokeWidth`, `strokeStyle` (`solid`, `dashed`, `dotted`), `textAlign`

Edges:

- `from`, `to`: node ids
- `fromSide`, `toSide`: `auto` (default), `top`, `bottom`, `left`, `right`
- `waypoints`: `[x, y]` bend points, always orthogonal
- `style`: `solid` (default), `dashed`, `dotted`
- `label`, and `font` for it
- `startArrowhead`, `endArrowhead`: `arrow` (default for the end), `null`, `bar`, `dot`, `triangle`

## Before returning

```bash
node "<tool>" validate "<output.excalidraw>" --strict-style
node "<tool>" inspect "<output.excalidraw>"
```

Fix every error and warning (overlapping shapes, arrows through shapes, text overflow) by changing spacing, line wrapping or waypoints, then compile again. Keep the spec file for follow-up corrections.

Return the output path, element count, canvas size and a short note on the layout.
