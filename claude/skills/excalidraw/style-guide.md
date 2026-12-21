# Excalidraw style guide

## Always

- `roughness: 0` on every element
- `roundness: null` on every element: sharp corners, and arrows that are straight or bend at 90 degrees
- Two fonts only. Excalifont (`fontFamily: 5`, spec `"font": "excalifont"`) for titles, prose, questions, edge labels and notes. JetBrains Mono (`fontFamily: 3`, spec `"font": "mono"`) for function names, commands, routes, table names and other code symbols

## Colour

White canvas (`#ffffff`), ink `#1e1e1e`, `strokeWidth: 1`, transparent fill. Keep it monochrome, and use colour only to highlight a change:

| Meaning          | `strokeColor` | `backgroundColor` |
| ---------------- | ------------- | ----------------- |
| Added or changed | `#2f9e44`     | `#ebfbee`         |
| Removed or error | `#e03131`     | `#fff5f5`         |
| Group boundary   | `#868e96`     | transparent, dashed |

## Shapes

| Element                  | Shape                                                        |
| ------------------------ | ------------------------------------------------------------ |
| Step                     | Rectangle, 1-3 short lines                                   |
| Decision                 | Diamond with a short question over 2-4 balanced lines        |
| Transition               | Solid arrow, labelled (`yes`, `no`) when it branches         |
| Async signal or event    | Dashed arrow with a label                                    |
| Note or open question    | Dashed rectangle (`kind: "callout"`) joined by a dashed arrow |
| Loop back                | Arrow routed around the outer margin with orthogonal `waypoints`, crossing no node |

## Layout

- Main flow on one vertical centre line, 110-150px between rows
- Side branches at least 240-300px apart, centre to centre
- Before vs After: a `Before` heading (text, `fontSize: 22`) over the left flow and `After` over the right, at least 220px of empty gutter between them, and matching steps on the same row
