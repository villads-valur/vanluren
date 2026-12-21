# Excalidraw Style Guide

## Non-negotiable visual invariants

Every generated element obeys three rules:

1. **Non-sloppy (`roughness: 0`)**: Crisp Architect strokes everywhere. Never set `roughness: 1` or `2`.
2. **Non-curved (`roundness: null`)**: Sharp corners on every rectangle, diamond, callout, and boundary box, and straight segments or crisp 90-degree orthogonal bends on every arrow and line. Never use curved splines or rounded box corners.
3. **Two fonts only**:
   - **Excalifont (`fontFamily: 5`, `"font": "excalifont"`)**: Default for titles, prose descriptions, decision questions, edge labels (`yes`, `no`), and callout notes.
   - **JetBrains Mono / Code (`fontFamily: 3`, `"font": "mono"`)**: Use for function names (`enqueueDocument`), CLI commands, HTTP routes, queue/table names, and code symbols.

## Palette and stroke defaults

- Canvas background: `#ffffff` (grid off).
- Default ink: `#1e1e1e`, `strokeWidth: 1`, `backgroundColor: "transparent"`, `fillStyle: "solid"`.
- Keep diagrams predominantly monochrome. Introduce subtle semantic accents only when highlighting a delta (for example in an `After` flow or architecture callout):
  - Added / highlighted step: `strokeColor: "#2f9e44"`, `backgroundColor: "#ebfbee"`
  - Removed / error path: `strokeColor: "#e03131"`, `backgroundColor: "#fff5f5"`
  - Neutral grouping boundary: `strokeColor: "#868e96"`, `strokeStyle: "dashed"`, `backgroundColor: "transparent"`

## Flow diagram grammar

- **Action / step**: Sharp rectangle (`type: "rectangle"`, `strokeStyle: "solid"`). Keep labels concise (1–3 short lines).
- **Decision / state check**: Sharp diamond (`type: "diamond"`). Phrase as a short question (`dispatcher\nalready\nrunning?`) wrapped across 2–4 balanced lines so the diamond stays compact.
- **Direct transition**: Solid arrow (`strokeStyle: "solid"`, `endArrowhead: "arrow"`), labeled inline (`yes`, `no`, `started`, `failed to start`) when branching.
- **Async signal / event / webhook**: Dashed arrow (`strokeStyle: "dashed"`, `endArrowhead: "arrow"`) with an explicit inline label (`when done\n(signal from workflow)`).
- **Invariant / rationale / open question callout**: Sharp dashed rectangle (`kind: "callout"`, `strokeStyle: "dashed"`) placed beside or below the relevant node and connected with a dashed arrow (`strokeStyle: "dashed"`).
- **Loop-backs**: Route loop-back arrows cleanly around the outer left or right margin using explicit orthogonal `waypoints` (`[[outerX, fromY], [outerX, toY]]`) so no segment crosses another node.

## Layout spacing rules

- Align the main flow along a constant horizontal center (`cx`), stepping down `110–150px` per rank (`cy`) depending on node height and edge labels.
- Separate parallel side branches horizontally by at least `240–300px` center-to-center so inline edge labels have breathing room.
- **Before vs After layout** (default when proposing a change or explaining a plan):
  - Place a standalone `Before` heading (`type: "text"`, `fontSize: 22`) above the left flow (for example `cx: 320`) and an `After` heading (`fontSize: 22`) above the right flow (for example `cx: 1050`), leaving at least `220px` of clear white gutter between the rightmost element of `Before` and the leftmost element of `After`.
  - Align corresponding steps at matching `cy` coordinates across `Before` and `After` so the reader can scan horizontally to see what changed.
