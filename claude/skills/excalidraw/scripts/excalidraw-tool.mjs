#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HAND_DRAWN_FONT_STACK =
  "'Excalifont', 'Virgil', 'Chalkboard SE', 'Segoe Print', 'Bradley Hand', 'Liberation Sans', sans-serif";
const NORMAL_FONT_STACK =
  "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const CODE_FONT_STACK =
  "'JetBrains Mono', '0xProto Nerd Font Mono', 'Cascadia Code', 'SFMono-Regular', Menlo, 'Liberation Mono', 'DejaVu Sans Mono', Consolas, monospace";

const DEFAULT_STROKE = '#1e1e1e';
const DEFAULT_BG = '#ffffff';
const EXCALIDRAW_PNG_KEYWORD = 'application/vnd.excalidraw+json';
const ALLOWED_STRICT_FONTS = new Set([3, 5]);

async function main() {
  const [command, ...rest] = process.argv.slice(2);

  if (!command || command === '--help' || command === '-h') {
    printUsage();
    return;
  }

  if (command === 'render') {
    await runRender(rest);
    return;
  }

  if (command === 'inspect') {
    runInspect(rest);
    return;
  }

  if (command === 'validate') {
    runValidate(rest);
    return;
  }

  if (command === 'fix-bindings') {
    runFixBindings(rest);
    return;
  }

  if (command === 'compile') {
    runCompile(rest);
    return;
  }

  throw new Error(`Unknown subcommand: ${command}`);
}

function printUsage() {
  process.stdout.write(
    [
      'Usage:',
      '  node excalidraw-tool.mjs render <input.excalidraw> <output.png> [--scale 2] [--padding 40] [--svg <out.svg>]',
      '  node excalidraw-tool.mjs inspect <input.excalidraw>',
      '  node excalidraw-tool.mjs validate <input.excalidraw> [--strict-style]',
      '  node excalidraw-tool.mjs fix-bindings <input.excalidraw> [output.excalidraw] [--strict-style]',
      '  node excalidraw-tool.mjs compile <spec.json> <output.excalidraw>',
      '',
    ].join('\n'),
  );
}

function parseFlags(args) {
  const positional = [];
  const flags = {};

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = args[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        flags[key] = next;
        i += 1;
      } else {
        flags[key] = true;
      }
    } else {
      positional.push(arg);
    }
  }

  return { positional, flags };
}

function readJson(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw);
}

function writeJson(filePath, value) {
  fs.mkdirSync(path.dirname(path.resolve(filePath)), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function createSeededRandom(seed) {
  let state = (Number(seed) || 1) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashStringToSeed(text) {
  let hash = 2166136261;
  const str = String(text);
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) || 1;
}

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function resolveFontFamilyId(fontInput, fallback = 5) {
  if (fontInput === 3 || fontInput === '3') return 3;
  if (fontInput === 5 || fontInput === '5') return 5;
  if (typeof fontInput === 'string') {
    const lower = fontInput.toLowerCase();
    if (
      lower === 'mono' ||
      lower === 'code' ||
      lower === 'jetbrains' ||
      lower === 'jetbrains-mono' ||
      lower === 'jetbrains mono' ||
      lower === 'cascadia'
    ) {
      return 3;
    }
    if (lower === 'excalifont' || lower === 'hand' || lower === 'default') {
      return 5;
    }
  }
  if (typeof fontInput === 'number') return fontInput;
  return fallback;
}

function fontStackForFamily(fontFamily) {
  if (fontFamily === 3 || fontFamily === 8) return CODE_FONT_STACK;
  if (fontFamily === 2 || fontFamily === 6 || fontFamily === 9 || fontFamily === 10) {
    return NORMAL_FONT_STACK;
  }
  return HAND_DRAWN_FONT_STACK;
}

function estimateCharWidthFactor(ch, isMonospace) {
  if (isMonospace) return 0.62;
  if ('ilI1!|.,:;\'`'.includes(ch)) return 0.3;
  if ('ftrj()[]{}'.includes(ch)) return 0.42;
  if (ch === ' ') return 0.34;
  if ('mwMW@%&QGO'.includes(ch)) return 0.82;
  if (ch >= 'A' && ch <= 'Z') return 0.67;
  if (ch.charCodeAt(0) > 0x2e80) return 1.02;
  return 0.57;
}

function estimateTextMetrics(text, fontSize = 16, lineHeight = 1.25, fontFamily = 5) {
  const lines = String(text ?? '').split('\n');
  const isMono = fontFamily === 3 || fontFamily === 8;
  let maxLineWidth = 0;

  for (const line of lines) {
    let width = 0;
    for (const ch of line) {
      width += estimateCharWidthFactor(ch, isMono) * fontSize;
    }
    if (width > maxLineWidth) maxLineWidth = width;
  }

  const singleLineHeight = fontSize * lineHeight;
  const totalHeight = Math.max(singleLineHeight, lines.length * singleLineHeight);
  return {
    lines,
    width: Math.ceil(maxLineWidth),
    height: Math.ceil(totalHeight),
    singleLineHeight,
  };
}

function strokeDasharray(strokeStyle, strokeWidth = 1) {
  if (strokeStyle === 'dashed') {
    const dash = Math.max(7, strokeWidth * 4.5);
    const gap = Math.max(5, strokeWidth * 3.5);
    return `${dash.toFixed(1)} ${gap.toFixed(1)}`;
  }
  if (strokeStyle === 'dotted') {
    const dot = Math.max(1.5, strokeWidth * 1.2);
    const gap = Math.max(4, strokeWidth * 3.2);
    return `${dot.toFixed(1)} ${gap.toFixed(1)}`;
  }
  return null;
}

function roughSegmentPath(x1, y1, x2, y2, rand, roughness = 0, passes = 2) {
  const length = Math.hypot(x2 - x1, y2 - y1);
  if (length < 0.5) return '';
  if (!roughness || roughness <= 0) {
    return `M ${fmt(x1)} ${fmt(y1)} L ${fmt(x2)} ${fmt(y2)}`;
  }

  const amp = Math.min(1.35, Math.max(0.35, length * 0.0045)) * Math.min(roughness, 2);
  const parts = [];

  for (let pass = 0; pass < passes; pass += 1) {
    const ox1 = (rand() - 0.5) * amp * (pass === 0 ? 0.7 : 1.1);
    const oy1 = (rand() - 0.5) * amp * (pass === 0 ? 0.7 : 1.1);
    const ox2 = (rand() - 0.5) * amp * (pass === 0 ? 0.7 : 1.1);
    const oy2 = (rand() - 0.5) * amp * (pass === 0 ? 0.7 : 1.1);
    const mx = (x1 + x2) / 2 + (rand() - 0.5) * amp * 1.5;
    const my = (y1 + y2) / 2 + (rand() - 0.5) * amp * 1.5;
    parts.push(
      `M ${fmt(x1 + ox1)} ${fmt(y1 + oy1)} Q ${fmt(mx)} ${fmt(my)} ${fmt(x2 + ox2)} ${fmt(y2 + oy2)}`,
    );
  }

  return parts.join(' ');
}

function fmt(num) {
  return Number(num).toFixed(2);
}

function roundedRectGeometryPath(x, y, w, h, radius) {
  const r = Math.max(0, Math.min(radius, Math.abs(w) / 2, Math.abs(h) / 2));
  if (r <= 0.5) {
    return `M ${fmt(x)} ${fmt(y)} L ${fmt(x + w)} ${fmt(y)} L ${fmt(x + w)} ${fmt(y + h)} L ${fmt(x)} ${fmt(y + h)} Z`;
  }
  return [
    `M ${fmt(x + r)} ${fmt(y)}`,
    `L ${fmt(x + w - r)} ${fmt(y)}`,
    `Q ${fmt(x + w)} ${fmt(y)} ${fmt(x + w)} ${fmt(y + r)}`,
    `L ${fmt(x + w)} ${fmt(y + h - r)}`,
    `Q ${fmt(x + w)} ${fmt(y + h)} ${fmt(x + w - r)} ${fmt(y + h)}`,
    `L ${fmt(x + r)} ${fmt(y + h)}`,
    `Q ${fmt(x)} ${fmt(y + h)} ${fmt(x)} ${fmt(y + h - r)}`,
    `L ${fmt(x)} ${fmt(y + r)}`,
    `Q ${fmt(x)} ${fmt(y)} ${fmt(x + r)} ${fmt(y)}`,
    'Z',
  ].join(' ');
}

function roughRectStrokePath(x, y, w, h, radius, rand, roughness, isDashed) {
  if (!roughness || roughness <= 0) {
    return roundedRectGeometryPath(x, y, w, h, radius);
  }

  const passes = isDashed ? 1 : 2;
  const r = Math.max(0, Math.min(radius, Math.abs(w) / 2, Math.abs(h) / 2));
  if (r > 0.5) {
    const parts = [];
    for (let p = 0; p < passes; p += 1) {
      const j = (rand() - 0.5) * 0.9 * roughness;
      parts.push(roundedRectGeometryPath(x + j, y - j, w, h, r));
    }
    return parts.join(' ');
  }

  return [
    roughSegmentPath(x, y, x + w, y, rand, roughness, passes),
    roughSegmentPath(x + w, y, x + w, y + h, rand, roughness, passes),
    roughSegmentPath(x + w, y + h, x, y + h, rand, roughness, passes),
    roughSegmentPath(x, y + h, x, y, rand, roughness, passes),
  ].join(' ');
}

function diamondVertices(x, y, w, h) {
  return [
    [x + w / 2, y],
    [x + w, y + h / 2],
    [x + w / 2, y + h],
    [x, y + h / 2],
  ];
}

function diamondFillPath(x, y, w, h) {
  const [top, right, bottom, left] = diamondVertices(x, y, w, h);
  return `M ${fmt(top[0])} ${fmt(top[1])} L ${fmt(right[0])} ${fmt(right[1])} L ${fmt(bottom[0])} ${fmt(bottom[1])} L ${fmt(left[0])} ${fmt(left[1])} Z`;
}

function roughDiamondStrokePath(x, y, w, h, rand, roughness, isDashed) {
  if (!roughness || roughness <= 0) {
    return diamondFillPath(x, y, w, h);
  }

  const passes = isDashed ? 1 : 2;
  const [top, right, bottom, left] = diamondVertices(x, y, w, h);
  return [
    roughSegmentPath(top[0], top[1], right[0], right[1], rand, roughness, passes),
    roughSegmentPath(right[0], right[1], bottom[0], bottom[1], rand, roughness, passes),
    roughSegmentPath(bottom[0], bottom[1], left[0], left[1], rand, roughness, passes),
    roughSegmentPath(left[0], left[1], top[0], top[1], rand, roughness, passes),
  ].join(' ');
}

function ellipseSvgPath(cx, cy, rx, ry, jitter = 0, rand = () => 0.5) {
  if (!jitter || jitter <= 0) {
    return [
      `M ${fmt(cx - rx)} ${fmt(cy)}`,
      `A ${fmt(rx)} ${fmt(ry)} 0 1 0 ${fmt(cx + rx)} ${fmt(cy)}`,
      `A ${fmt(rx)} ${fmt(ry)} 0 1 0 ${fmt(cx - rx)} ${fmt(cy)}`,
      'Z',
    ].join(' ');
  }

  const steps = 36;
  const pts = [];
  for (let i = 0; i <= steps; i += 1) {
    const theta = (i / steps) * Math.PI * 2;
    const jx = (rand() - 0.5) * jitter;
    const jy = (rand() - 0.5) * jitter;
    pts.push([cx + Math.cos(theta) * rx + jx, cy + Math.sin(theta) * ry + jy]);
  }
  return pts
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${fmt(pt[0])} ${fmt(pt[1])}`)
    .concat(['Z'])
    .join(' ');
}

function renderFillMarkup(clipId, shapeFillPath, x, y, w, h, el, rand, defsOut) {
  const bg = el.backgroundColor;
  if (!bg || bg === 'transparent' || bg === 'none') return '';

  const fillStyle = el.fillStyle || 'solid';
  if (fillStyle === 'solid') {
    return `<path d="${shapeFillPath}" fill="${escapeXml(bg)}" stroke="none"/>`;
  }

  defsOut.push(`<clipPath id="${clipId}"><path d="${shapeFillPath}"/></clipPath>`);
  const diag = Math.hypot(w, h) + 24;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const step = 8;
  const angles = fillStyle === 'cross-hatch' ? [-41, 49] : [-41];
  const roughness = el.roughness ?? 0;
  const lines = [];

  for (const deg of angles) {
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const nx = -sin;
    const ny = cos;

    for (let offset = -diag; offset <= diag; offset += step) {
      const px = cx + nx * offset;
      const py = cy + ny * offset;
      const x1 = px - cos * diag;
      const y1 = py - sin * diag;
      const x2 = px + cos * diag;
      const y2 = py + sin * diag;
      lines.push(roughSegmentPath(x1, y1, x2, y2, rand, roughness > 0 ? 0.7 : 0, 1));
    }
  }

  return `<g clip-path="url(#${clipId})"><path d="${lines.join(' ')}" fill="none" stroke="${escapeXml(bg)}" stroke-width="${fmt(Math.max(1, (el.strokeWidth || 1) * 0.85))}" stroke-linecap="round"/></g>`;
}

function catmullRomSplinePath(points) {
  if (points.length < 2) return '';
  if (points.length === 2) {
    return `M ${fmt(points[0][0])} ${fmt(points[0][1])} L ${fmt(points[1][0])} ${fmt(points[1][1])}`;
  }

  const parts = [`M ${fmt(points[0][0])} ${fmt(points[0][1])}`];
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const cp1x = p1[0] + (p2[0] - p0[0]) / 6;
    const cp1y = p1[1] + (p2[1] - p0[1]) / 6;
    const cp2x = p2[0] - (p3[0] - p1[0]) / 6;
    const cp2y = p2[1] - (p3[1] - p1[1]) / 6;

    parts.push(
      `C ${fmt(cp1x)} ${fmt(cp1y)}, ${fmt(cp2x)} ${fmt(cp2y)}, ${fmt(p2[0])} ${fmt(p2[1])}`,
    );
  }
  return parts.join(' ');
}

function polylineMidpoint(absPoints) {
  if (absPoints.length === 0) return [0, 0];
  if (absPoints.length === 1) return absPoints[0];

  let total = 0;
  const segLengths = [];
  for (let i = 0; i < absPoints.length - 1; i += 1) {
    const len = Math.hypot(
      absPoints[i + 1][0] - absPoints[i][0],
      absPoints[i + 1][1] - absPoints[i][1],
    );
    segLengths.push(len);
    total += len;
  }

  const half = total / 2;
  let acc = 0;
  for (let i = 0; i < segLengths.length; i += 1) {
    if (acc + segLengths[i] >= half && segLengths[i] > 0) {
      const ratio = (half - acc) / segLengths[i];
      return [
        absPoints[i][0] + (absPoints[i + 1][0] - absPoints[i][0]) * ratio,
        absPoints[i][1] + (absPoints[i + 1][1] - absPoints[i][1]) * ratio,
      ];
    }
    acc += segLengths[i];
  }

  return absPoints[Math.floor(absPoints.length / 2)];
}

function arrowheadMarkup(tipX, tipY, fromX, fromY, kind, strokeColor, strokeWidth, bg) {
  if (!kind) return '';
  const dx = tipX - fromX;
  const dy = tipY - fromY;
  const len = Math.hypot(dx, dy);
  if (len < 0.001) return '';

  const ux = dx / len;
  const uy = dy / len;
  const size = Math.max(9.5, 8 + strokeWidth * 2.4);
  const spread = (26 * Math.PI) / 180;
  const cos = Math.cos(spread);
  const sin = Math.sin(spread);

  const wx1 = tipX - size * (ux * cos - uy * sin);
  const wy1 = tipY - size * (uy * cos + ux * sin);
  const wx2 = tipX - size * (ux * cos + uy * sin);
  const wy2 = tipY - size * (uy * cos - ux * sin);

  if (kind === 'arrow') {
    return `<path d="M ${fmt(wx1)} ${fmt(wy1)} L ${fmt(tipX)} ${fmt(tipY)} L ${fmt(wx2)} ${fmt(wy2)}" fill="none" stroke="${escapeXml(strokeColor)}" stroke-width="${fmt(strokeWidth)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }

  if (kind === 'triangle' || kind === 'triangle_outline') {
    const fill = kind === 'triangle' ? strokeColor : bg;
    return `<polygon points="${fmt(tipX)},${fmt(tipY)} ${fmt(wx1)},${fmt(wy1)} ${fmt(wx2)},${fmt(wy2)}" fill="${escapeXml(fill)}" stroke="${escapeXml(strokeColor)}" stroke-width="${fmt(strokeWidth)}" stroke-linejoin="round"/>`;
  }

  if (kind === 'bar') {
    const half = size * 0.55;
    const px = -uy * half;
    const py = ux * half;
    return `<line x1="${fmt(tipX - px)}" y1="${fmt(tipY - py)}" x2="${fmt(tipX + px)}" y2="${fmt(tipY + py)}" stroke="${escapeXml(strokeColor)}" stroke-width="${fmt(strokeWidth)}" stroke-linecap="round"/>`;
  }

  if (kind === 'dot' || kind === 'circle' || kind === 'circle_outline') {
    const r = size * 0.36;
    const fill = kind === 'circle_outline' ? bg : strokeColor;
    return `<circle cx="${fmt(tipX - ux * r)}" cy="${fmt(tipY - uy * r)}" r="${fmt(r)}" fill="${escapeXml(fill)}" stroke="${escapeXml(strokeColor)}" stroke-width="${fmt(strokeWidth)}"/>`;
  }

  if (kind === 'diamond' || kind === 'diamond_outline') {
    const fill = kind === 'diamond_outline' ? bg : strokeColor;
    const midX = tipX - ux * size * 0.55;
    const midY = tipY - uy * size * 0.55;
    const backX = tipX - ux * size * 1.1;
    const backY = tipY - uy * size * 1.1;
    const side = size * 0.35;
    const sx = -uy * side;
    const sy = ux * side;
    return `<polygon points="${fmt(tipX)},${fmt(tipY)} ${fmt(midX + sx)},${fmt(midY + sy)} ${fmt(backX)},${fmt(backY)} ${fmt(midX - sx)},${fmt(midY - sy)}" fill="${escapeXml(fill)}" stroke="${escapeXml(strokeColor)}" stroke-width="${fmt(strokeWidth)}" stroke-linejoin="round"/>`;
  }

  return '';
}

function getElementBounds(el, elementById) {
  if (el.type === 'arrow' || el.type === 'line' || el.type === 'freedraw') {
    const pts = Array.isArray(el.points) && el.points.length > 0 ? el.points : [[0, 0]];
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [px, py] of pts) {
      const ax = (el.x || 0) + px;
      const ay = (el.y || 0) + py;
      if (ax < minX) minX = ax;
      if (ay < minY) minY = ay;
      if (ax > maxX) maxX = ax;
      if (ay > maxY) maxY = ay;
    }
    return { minX: minX - 12, minY: minY - 12, maxX: maxX + 12, maxY: maxY + 12 };
  }

  if (el.type === 'text' && el.containerId && elementById.has(el.containerId)) {
    const parent = elementById.get(el.containerId);
    if (parent.type === 'arrow' || parent.type === 'line') {
      const absPts = (parent.points || [[0, 0]]).map(([px, py]) => [parent.x + px, parent.y + py]);
      const [mx, my] = polylineMidpoint(absPts);
      const metrics = estimateTextMetrics(
        el.text || '',
        el.fontSize || 16,
        el.lineHeight || 1.25,
        el.fontFamily || 5,
      );
      const w = Math.max(el.width || 0, metrics.width);
      const h = Math.max(el.height || 0, metrics.height);
      return {
        minX: mx - w / 2 - 8,
        minY: my - h / 2 - 8,
        maxX: mx + w / 2 + 8,
        maxY: my + h / 2 + 8,
      };
    }
  }

  const x = el.x || 0;
  const y = el.y || 0;
  const w = el.width || 0;
  const h = el.height || 0;
  const minX = Math.min(x, x + w);
  const maxX = Math.max(x, x + w);
  const minY = Math.min(y, y + h) - (el.type === 'frame' || el.type === 'magicframe' ? 28 : 0);
  const maxY = Math.max(y, y + h);
  return { minX, minY, maxX, maxY };
}

function sceneToSvg(scene, options = {}) {
  const padding = Number(options.padding ?? 40);
  const elements = (scene.elements || []).filter((el) => el && !el.isDeleted);
  const bg = scene.appState?.viewBackgroundColor || DEFAULT_BG;

  if (elements.length === 0) {
    return {
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200" viewBox="0 0 400 200"><rect width="400" height="200" fill="${escapeXml(bg)}"/><text x="200" y="105" text-anchor="middle" font-family="${NORMAL_FONT_STACK}" font-size="16" fill="#888888">(Empty Excalidraw scene)</text></svg>`,
      width: 400,
      height: 200,
      elementsCount: 0,
    };
  }

  const elementById = new Map(elements.map((el) => [el.id, el]));
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const el of elements) {
    const b = getElementBounds(el, elementById);
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
  }

  const viewX = Math.floor(minX - padding);
  const viewY = Math.floor(minY - padding);
  const viewW = Math.max(120, Math.ceil(maxX - minX + padding * 2));
  const viewH = Math.max(80, Math.ceil(maxY - minY + padding * 2));

  const defs = [];
  const shapeNodes = [];
  const edgeNodes = [];
  const textNodes = [];

  for (const el of elements) {
    if (el.type === 'text') continue;
    if (el.type === 'arrow' || el.type === 'line' || el.type === 'freedraw') {
      edgeNodes.push(renderLinearElement(el, bg));
    } else {
      shapeNodes.push(renderShapeElement(el, scene, defs));
    }
  }

  for (const el of elements) {
    if (el.type !== 'text') continue;
    textNodes.push(renderTextElement(el, elementById, bg));
  }

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${viewW}" height="${viewH}" viewBox="${viewX} ${viewY} ${viewW} ${viewH}">`,
    defs.length > 0 ? `<defs>${defs.join('')}</defs>` : '',
    `<rect x="${viewX}" y="${viewY}" width="${viewW}" height="${viewH}" fill="${escapeXml(bg)}"/>`,
    ...shapeNodes,
    ...edgeNodes,
    ...textNodes,
    '</svg>',
  ].join('\n');

  return { svg, width: viewW, height: viewH, elementsCount: elements.length };
}

function wrapTransformAndOpacity(el, cx, cy, inner) {
  const attrs = [];
  if (el.opacity !== undefined && el.opacity < 100) {
    attrs.push(`opacity="${fmt(Math.max(0, el.opacity) / 100)}"`);
  }
  if (el.angle) {
    const deg = (el.angle * 180) / Math.PI;
    attrs.push(`transform="rotate(${fmt(deg)} ${fmt(cx)} ${fmt(cy)})"`);
  }
  if (attrs.length === 0) return inner;
  return `<g ${attrs.join(' ')}>${inner}</g>`;
}

function renderShapeElement(el, scene, defs) {
  const x = el.x || 0;
  const y = el.y || 0;
  const w = el.width || 0;
  const h = el.height || 0;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const strokeColor = el.strokeColor || DEFAULT_STROKE;
  const strokeWidth = el.strokeWidth ?? 1;
  const strokeStyle = el.strokeStyle || 'solid';
  const roughness = el.roughness ?? 0;
  const dash = strokeDasharray(strokeStyle, strokeWidth);
  const dashAttr = dash ? ` stroke-dasharray="${dash}"` : '';
  const isDashed = Boolean(dash);
  const rand = createSeededRandom(el.seed || hashStringToSeed(el.id));
  const clipId = `clip_${String(el.id).replace(/[^a-zA-Z0-9_-]/g, '_')}`;

  if (el.type === 'frame' || el.type === 'magicframe') {
    const label = el.name ? escapeXml(el.name) : '';
    const inner = [
      `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" fill="none" stroke="#adb5bd" stroke-width="1.2"/>`,
      label
        ? `<text x="${fmt(x + 4)}" y="${fmt(y - 8)}" font-family="${HAND_DRAWN_FONT_STACK}" font-size="14" font-weight="500" fill="#6c757d">${label}</text>`
        : '',
    ].join('');
    return wrapTransformAndOpacity(el, cx, cy, inner);
  }

  if (el.type === 'image') {
    const fileEntry = scene.files?.[el.fileId];
    if (!fileEntry?.dataURL) {
      return `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" fill="#f8f9fa" stroke="#adb5bd" stroke-dasharray="4 4"/>`;
    }
    const inner = `<image x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" href="${escapeXml(fileEntry.dataURL)}" preserveAspectRatio="none"/>`;
    return wrapTransformAndOpacity(el, cx, cy, inner);
  }

  if (el.type === 'rectangle') {
    const radius = el.roundness
      ? el.roundness.type === 2
        ? Math.min(Math.abs(w), Math.abs(h)) * 0.25
        : Math.min(26, Math.min(Math.abs(w), Math.abs(h)) * 0.22)
      : 0;
    const fillGeom = roundedRectGeometryPath(x, y, w, h, radius);
    const fillSvg = renderFillMarkup(clipId, fillGeom, x, y, w, h, el, rand, defs);
    const strokeJoin = roughness > 0 ? 'round' : 'miter';
    const strokePath =
      strokeColor === 'transparent'
        ? ''
        : `<path d="${roughRectStrokePath(x, y, w, h, radius, rand, roughness, isDashed)}" fill="none" stroke="${escapeXml(strokeColor)}" stroke-width="${fmt(strokeWidth)}"${dashAttr} stroke-linecap="square" stroke-linejoin="${strokeJoin}"/>`;
    return wrapTransformAndOpacity(el, cx, cy, `${fillSvg}${strokePath}`);
  }

  if (el.type === 'diamond') {
    const fillGeom = diamondFillPath(x, y, w, h);
    const fillSvg = renderFillMarkup(clipId, fillGeom, x, y, w, h, el, rand, defs);
    const strokeJoin = roughness > 0 ? 'round' : 'miter';
    const strokePath =
      strokeColor === 'transparent'
        ? ''
        : `<path d="${roughDiamondStrokePath(x, y, w, h, rand, roughness, isDashed)}" fill="none" stroke="${escapeXml(strokeColor)}" stroke-width="${fmt(strokeWidth)}"${dashAttr} stroke-linecap="square" stroke-linejoin="${strokeJoin}"/>`;
    return wrapTransformAndOpacity(el, cx, cy, `${fillSvg}${strokePath}`);
  }

  if (el.type === 'ellipse') {
    const rx = Math.abs(w) / 2;
    const ry = Math.abs(h) / 2;
    const fillGeom = ellipseSvgPath(cx, cy, rx, ry, 0);
    const fillSvg = renderFillMarkup(clipId, fillGeom, x, y, w, h, el, rand, defs);
    const passes = roughness > 0 && !isDashed ? 2 : 1;
    const strokePaths = [];
    for (let p = 0; p < passes; p += 1) {
      strokePaths.push(ellipseSvgPath(cx, cy, rx, ry, roughness > 0 ? 0.8 * roughness : 0, rand));
    }
    const strokeSvg =
      strokeColor === 'transparent'
        ? ''
        : `<path d="${strokePaths.join(' ')}" fill="none" stroke="${escapeXml(strokeColor)}" stroke-width="${fmt(strokeWidth)}"${dashAttr} stroke-linecap="round"/>`;
    return wrapTransformAndOpacity(el, cx, cy, `${fillSvg}${strokeSvg}`);
  }

  return '';
}

function renderLinearElement(el, bg) {
  const pts = Array.isArray(el.points) && el.points.length > 0 ? el.points : [[0, 0]];
  const absPts = pts.map(([px, py]) => [(el.x || 0) + px, (el.y || 0) + py]);
  if (absPts.length < 2) return '';

  const strokeColor = el.strokeColor || DEFAULT_STROKE;
  const strokeWidth = el.strokeWidth ?? 1;
  const strokeStyle = el.strokeStyle || 'solid';
  const roughness = el.roughness ?? 0;
  const dash = strokeDasharray(strokeStyle, strokeWidth);
  const dashAttr = dash ? ` stroke-dasharray="${dash}"` : '';
  const isDashed = Boolean(dash);
  const rand = createSeededRandom(el.seed || hashStringToSeed(el.id));

  let pathData = '';
  const isCurved = Boolean(el.roundness) && !el.elbowed && absPts.length >= 3;

  if (el.type === 'freedraw' || isCurved) {
    pathData = catmullRomSplinePath(absPts);
  } else if (!roughness || roughness <= 0) {
    pathData = absPts
      .map(([px, py], idx) => `${idx === 0 ? 'M' : 'L'} ${fmt(px)} ${fmt(py)}`)
      .join(' ');
  } else {
    const segs = [];
    for (let i = 0; i < absPts.length - 1; i += 1) {
      segs.push(
        roughSegmentPath(
          absPts[i][0],
          absPts[i][1],
          absPts[i + 1][0],
          absPts[i + 1][1],
          rand,
          roughness,
          isDashed ? 1 : 2,
        ),
      );
    }
    pathData = segs.join(' ');
  }

  const lineJoin = roughness > 0 ? 'round' : 'miter';
  const parts = [
    `<path d="${pathData}" fill="none" stroke="${escapeXml(strokeColor)}" stroke-width="${fmt(strokeWidth)}"${dashAttr} stroke-linecap="round" stroke-linejoin="${lineJoin}"/>`,
  ];

  if (el.type === 'arrow') {
    const n = absPts.length;
    if (el.endArrowhead) {
      parts.push(
        arrowheadMarkup(
          absPts[n - 1][0],
          absPts[n - 1][1],
          absPts[n - 2][0],
          absPts[n - 2][1],
          el.endArrowhead,
          strokeColor,
          strokeWidth,
          bg,
        ),
      );
    }
    if (el.startArrowhead) {
      parts.push(
        arrowheadMarkup(
          absPts[0][0],
          absPts[0][1],
          absPts[1][0],
          absPts[1][1],
          el.startArrowhead,
          strokeColor,
          strokeWidth,
          bg,
        ),
      );
    }
  }

  const cx = (el.x || 0) + (el.width || 0) / 2;
  const cy = (el.y || 0) + (el.height || 0) / 2;
  return wrapTransformAndOpacity(el, cx, cy, parts.join(''));
}

function renderTextElement(el, elementById, bg) {
  const rawText = String(el.text ?? '');
  if (!rawText.trim()) return '';

  const fontSize = el.fontSize || 16;
  const lineHeight = el.lineHeight || 1.25;
  const fontFamily = el.fontFamily || 5;
  const fontStack = fontStackForFamily(fontFamily);
  const fill = el.strokeColor || DEFAULT_STROKE;
  const metrics = estimateTextMetrics(rawText, fontSize, lineHeight, fontFamily);
  const lines = metrics.lines;
  const stepY = fontSize * lineHeight;
  const totalTextHeight = lines.length * stepY;

  const parent = el.containerId ? elementById.get(el.containerId) : null;

  if (parent && (parent.type === 'arrow' || parent.type === 'line')) {
    const absPts = (parent.points || [[0, 0]]).map(([px, py]) => [parent.x + px, parent.y + py]);
    const [mx, my] =
      el.x !== undefined && el.y !== undefined && el.autopositioned === false
        ? [el.x + (el.width || metrics.width) / 2, el.y + (el.height || metrics.height) / 2]
        : polylineMidpoint(absPts);

    const boxW = Math.max(metrics.width, el.width || 0) + 10;
    const boxH = totalTextHeight + 6;
    const startBaselineY = my - totalTextHeight / 2 + fontSize * 0.84;

    const tspans = lines
      .map(
        (line, idx) =>
          `<tspan x="${fmt(mx)}" y="${fmt(startBaselineY + idx * stepY)}">${escapeXml(line || ' ')}</tspan>`,
      )
      .join('');

    return [
      `<rect x="${fmt(mx - boxW / 2)}" y="${fmt(my - boxH / 2)}" width="${fmt(boxW)}" height="${fmt(boxH)}" fill="${escapeXml(bg)}"/>`,
      `<text text-anchor="middle" font-family="${fontStack}" font-size="${fmt(fontSize)}" fill="${escapeXml(fill)}">${tspans}</text>`,
    ].join('');
  }

  if (parent) {
    const px = parent.x || 0;
    const py = parent.y || 0;
    const pw = parent.width || 0;
    const ph = parent.height || 0;
    const align = el.textAlign || 'center';
    const vAlign = el.verticalAlign || 'middle';
    const pad = 10;

    const anchorX =
      align === 'left' ? px + pad : align === 'right' ? px + pw - pad : px + pw / 2;
    const textAnchor = align === 'left' ? 'start' : align === 'right' ? 'end' : 'middle';

    let topY = py + (ph - totalTextHeight) / 2;
    if (vAlign === 'top') topY = py + pad;
    if (vAlign === 'bottom') topY = py + ph - pad - totalTextHeight;
    const firstBaseline = topY + fontSize * 0.84;

    const tspans = lines
      .map(
        (line, idx) =>
          `<tspan x="${fmt(anchorX)}" y="${fmt(firstBaseline + idx * stepY)}">${escapeXml(line || ' ')}</tspan>`,
      )
      .join('');

    const inner = `<text text-anchor="${textAnchor}" font-family="${fontStack}" font-size="${fmt(fontSize)}" fill="${escapeXml(fill)}">${tspans}</text>`;
    return wrapTransformAndOpacity(parent, px + pw / 2, py + ph / 2, inner);
  }

  const x = el.x || 0;
  const y = el.y || 0;
  const w = el.width || metrics.width;
  const align = el.textAlign || 'left';
  const anchorX = align === 'center' ? x + w / 2 : align === 'right' ? x + w : x;
  const textAnchor = align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start';
  const firstBaseline = y + fontSize * 0.86;

  const tspans = lines
    .map(
      (line, idx) =>
        `<tspan x="${fmt(anchorX)}" y="${fmt(firstBaseline + idx * stepY)}">${escapeXml(line || ' ')}</tspan>`,
    )
    .join('');

  const cx = x + w / 2;
  const cy = y + totalTextHeight / 2;
  return wrapTransformAndOpacity(
    el,
    cx,
    cy,
    `<text text-anchor="${textAnchor}" font-family="${fontStack}" font-size="${fmt(fontSize)}" fill="${escapeXml(fill)}">${tspans}</text>`,
  );
}

function resolveSharp() {
  const candidates = [];

  let cursor = process.cwd();
  while (true) {
    candidates.push(path.join(cursor, 'package.json'));
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }

  for (const pkgPath of candidates) {
    if (!fs.existsSync(pkgPath)) continue;
    try {
      const req = createRequire(pkgPath);
      return req('sharp');
    } catch {
      continue;
    }
  }

  return null;
}

function findExecutable(names) {
  const pathDirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const name of names) {
    if (path.isAbsolute(name)) {
      if (fs.existsSync(name)) return name;
      continue;
    }
    for (const dir of pathDirs) {
      const full = path.join(dir, name);
      if (fs.existsSync(full)) return full;
    }
  }
  return null;
}

async function rasterizeSvgToPngBuffer(svgString, width, height, requestedScale = 2) {
  const maxDimension = 3200;
  const rawScale = Math.max(1, Number(requestedScale) || 2);
  const clampedScale = Math.min(rawScale, maxDimension / Math.max(width, height, 1));
  const targetWidth = Math.max(1, Math.round(width * clampedScale));
  const targetHeight = Math.max(1, Math.round(height * clampedScale));

  const sharp = resolveSharp();
  if (sharp) {
    const density = Math.max(36, Math.round(72 * clampedScale));
    return sharp(Buffer.from(svgString, 'utf8'), { density, limitInputPixels: false })
      .resize(targetWidth, targetHeight, { fit: 'fill' })
      .png()
      .toBuffer();
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'excalidraw-render-'));
  const tmpSvg = path.join(tmpDir, 'scene.svg');
  const tmpPng = path.join(tmpDir, 'scene.png');

  try {
    fs.writeFileSync(tmpSvg, svgString, 'utf8');

    const rsvg = findExecutable(['rsvg-convert']);
    if (rsvg) {
      const res = spawnSync(
        rsvg,
        ['-w', String(targetWidth), '-h', String(targetHeight), '-o', tmpPng, tmpSvg],
        { encoding: 'utf8' },
      );
      if (res.status === 0 && fs.existsSync(tmpPng)) {
        return fs.readFileSync(tmpPng);
      }
    }

    const resvg = findExecutable(['resvg']);
    if (resvg) {
      const res = spawnSync(
        resvg,
        ['-w', String(targetWidth), '-h', String(targetHeight), tmpSvg, tmpPng],
        { encoding: 'utf8' },
      );
      if (res.status === 0 && fs.existsSync(tmpPng)) {
        return fs.readFileSync(tmpPng);
      }
    }

    const chrome = findExecutable([
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/google-chrome',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
    ]);
    if (chrome) {
      const htmlPath = path.join(tmpDir, 'scene.html');
      const profileDir = path.join(tmpDir, 'profile');
      fs.mkdirSync(profileDir, { recursive: true });
      fs.writeFileSync(
        htmlPath,
        `<!doctype html><html><body style="margin:0;padding:0;overflow:hidden;background:#fff">${svgString}</body></html>`,
        'utf8',
      );
      const res = spawnSync(
        chrome,
        [
          '--headless=new',
          '--no-sandbox',
          '--disable-gpu',
          '--no-first-run',
          `--user-data-dir=${profileDir}`,
          `--window-size=${Math.ceil(width)},${Math.ceil(height)}`,
          `--force-device-scale-factor=${clampedScale}`,
          `--screenshot=${tmpPng}`,
          `file://${htmlPath}`,
        ],
        { encoding: 'utf8', timeout: 15000 },
      );
      if (res.status === 0 && fs.existsSync(tmpPng)) {
        return fs.readFileSync(tmpPng);
      }
    }

    const qlmanage = findExecutable(['/usr/bin/qlmanage']);
    if (qlmanage) {
      const maxSide = String(Math.max(targetWidth, targetHeight));
      const res = spawnSync(qlmanage, ['-t', '-s', maxSide, '-o', tmpDir, tmpSvg], {
        encoding: 'utf8',
        timeout: 15000,
      });
      const candidate = `${tmpSvg}.png`;
      if (res.status === 0 && fs.existsSync(candidate)) {
        return fs.readFileSync(candidate);
      }
    }

    throw new Error(
      'No local SVG-to-PNG rasterizer succeeded (tried sharp, rsvg-convert, resvg, headless Chrome, qlmanage).',
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function embedExcalidrawSceneInPng(pngBuffer, sceneJsonString) {
  const pngSig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (pngBuffer.length < 16 || !pngBuffer.subarray(0, 8).equals(pngSig)) {
    return pngBuffer;
  }

  const keywordBytes = Buffer.from(EXCALIDRAW_PNG_KEYWORD, 'latin1');
  const payload = Buffer.from(
    JSON.stringify({
      version: '2',
      encoding: 'bstring',
      compressed: false,
      encoded: encodeURIComponent(sceneJsonString),
    }),
    'latin1',
  );
  const chunkData = Buffer.concat([keywordBytes, Buffer.from([0]), payload]);
  const chunkType = Buffer.from('tEXt', 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(chunkData.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([chunkType, chunkData])), 0);
  const textChunk = Buffer.concat([lenBuf, chunkType, chunkData, crcBuf]);

  let offset = 8;
  while (offset + 8 <= pngBuffer.length) {
    const length = pngBuffer.readUInt32BE(offset);
    const type = pngBuffer.subarray(offset + 4, offset + 8).toString('ascii');
    if (type === 'IEND') {
      return Buffer.concat([pngBuffer.subarray(0, offset), textChunk, pngBuffer.subarray(offset)]);
    }
    offset += 12 + length;
  }

  return pngBuffer;
}

async function runRender(args) {
  const { positional, flags } = parseFlags(args);
  const [inputPath, outputPath] = positional;
  if (!inputPath || !outputPath) {
    throw new Error('Usage: render <input.excalidraw> <output.png> [--scale 2] [--padding 40]');
  }

  const rawText = fs.readFileSync(inputPath, 'utf8');
  const scene = JSON.parse(rawText);
  const { svg, width, height, elementsCount } = sceneToSvg(scene, {
    padding: flags.padding ?? 40,
  });

  if (typeof flags.svg === 'string') {
    fs.mkdirSync(path.dirname(path.resolve(flags.svg)), { recursive: true });
    fs.writeFileSync(flags.svg, svg, 'utf8');
  }

  if (outputPath.endsWith('.svg')) {
    fs.mkdirSync(path.dirname(path.resolve(outputPath)), { recursive: true });
    fs.writeFileSync(outputPath, svg, 'utf8');
    process.stdout.write(
      `${JSON.stringify({ ok: true, output: path.resolve(outputPath), width, height, elementsCount })}\n`,
    );
    return;
  }

  const rawPng = await rasterizeSvgToPngBuffer(svg, width, height, flags.scale ?? 2);
  const finalPng = embedExcalidrawSceneInPng(rawPng, rawText);
  fs.mkdirSync(path.dirname(path.resolve(outputPath)), { recursive: true });
  fs.writeFileSync(outputPath, finalPng);

  process.stdout.write(
    `${JSON.stringify({ ok: true, output: path.resolve(outputPath), width, height, elementsCount })}\n`,
  );
}

function runInspect(args) {
  const { positional } = parseFlags(args);
  const [inputPath] = positional;
  if (!inputPath) throw new Error('Usage: inspect <input.excalidraw>');

  const scene = readJson(inputPath);
  const elements = (scene.elements || []).filter((el) => el && !el.isDeleted);
  const byId = new Map(elements.map((el) => [el.id, el]));

  const textByContainer = new Map();
  for (const el of elements) {
    if (el.type === 'text' && el.containerId) {
      textByContainer.set(el.containerId, el.text);
    }
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const el of elements) {
    const b = getElementBounds(el, byId);
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
  }

  const out = [];
  out.push(`File: ${path.resolve(inputPath)}`);
  out.push(
    `Visible elements: ${elements.length} | Background: ${scene.appState?.viewBackgroundColor || DEFAULT_BG}`,
  );
  if (elements.length > 0) {
    out.push(
      `Canvas bounds: x=[${Math.round(minX)}..${Math.round(maxX)}] y=[${Math.round(minY)}..${Math.round(maxY)}] (${Math.round(maxX - minX)}x${Math.round(maxY - minY)})`,
    );
  }
  out.push('');
  out.push('Shapes & Frames:');

  for (const el of elements) {
    if (el.type === 'text' || el.type === 'arrow' || el.type === 'line') continue;
    const label = textByContainer.get(el.id) ?? el.name ?? '';
    const cleanLabel = label ? ` label=${JSON.stringify(label)}` : '';
    const style =
      el.strokeStyle && el.strokeStyle !== 'solid' ? ` strokeStyle=${el.strokeStyle}` : '';
    const bg =
      el.backgroundColor && el.backgroundColor !== 'transparent' ? ` bg=${el.backgroundColor}` : '';
    out.push(
      `  [${el.id}] ${el.type} @ (${Math.round(el.x)}, ${Math.round(el.y)}) ${Math.round(el.width)}x${Math.round(el.height)}${style}${bg}${cleanLabel}`,
    );
  }

  const standaloneTexts = elements.filter((el) => el.type === 'text' && !el.containerId);
  if (standaloneTexts.length > 0) {
    out.push('');
    out.push('Standalone Text:');
    for (const el of standaloneTexts) {
      out.push(
        `  [${el.id}] (${Math.round(el.x)}, ${Math.round(el.y)}) font=${el.fontFamily || 5} size=${el.fontSize || 16} text=${JSON.stringify(el.text)}`,
      );
    }
  }

  const edges = elements.filter((el) => el.type === 'arrow' || el.type === 'line');
  if (edges.length > 0) {
    out.push('');
    out.push('Arrows & Lines:');
    for (const el of edges) {
      const startId = el.startBinding?.elementId;
      const endId = el.endBinding?.elementId;
      const fromDesc = startId ? `${startId}` : `(${Math.round(el.x)}, ${Math.round(el.y)})`;
      const pts = el.points || [[0, 0]];
      const last = pts[pts.length - 1];
      const toDesc = endId
        ? `${endId}`
        : `(${Math.round((el.x || 0) + last[0])}, ${Math.round((el.y || 0) + last[1])})`;
      const label = textByContainer.get(el.id);
      const labelDesc = label ? ` label=${JSON.stringify(label)}` : '';
      const style =
        el.strokeStyle && el.strokeStyle !== 'solid' ? ` style=${el.strokeStyle}` : '';
      out.push(`  [${el.id}] ${el.type}: ${fromDesc} -> ${toDesc} (${pts.length} pts)${style}${labelDesc}`);
    }
  }

  process.stdout.write(`${out.join('\n')}\n`);
}

function validateScene(scene, options = {}) {
  const strictStyle = Boolean(options.strictStyle);
  const errors = [];
  const warnings = [];

  if (!scene || typeof scene !== 'object') {
    return { errors: ['Root JSON must be an object'], warnings };
  }
  if (scene.type !== 'excalidraw') {
    errors.push(`Expected root "type": "excalidraw", got ${JSON.stringify(scene.type)}`);
  }
  if (!Array.isArray(scene.elements)) {
    errors.push('Expected root "elements" array');
    return { errors, warnings };
  }

  const active = scene.elements.filter((el) => el && !el.isDeleted);
  const byId = new Map();

  for (const el of active) {
    if (!el.id) {
      errors.push(`Element of type ${el.type} is missing "id"`);
      continue;
    }
    if (byId.has(el.id)) {
      errors.push(`Duplicate element id: ${el.id}`);
    }
    byId.set(el.id, el);
  }

  for (const el of active) {
    if (strictStyle) {
      if ((el.roughness ?? 0) !== 0) {
        errors.push(`Style rule violation on [${el.id}]: roughness must be 0 (non-sloppy), got ${el.roughness}`);
      }
      if (el.roundness !== null && el.roundness !== undefined) {
        errors.push(`Style rule violation on [${el.id}]: roundness must be null (non-curved)`);
      }
      if (el.type === 'text' && !ALLOWED_STRICT_FONTS.has(el.fontFamily)) {
        errors.push(
          `Style rule violation on [${el.id}]: fontFamily must be 5 (Excalifont) or 3 (JetBrains Mono / Code), got ${el.fontFamily}`,
        );
      }
    }

    if (el.type === 'text' && el.containerId) {
      const parent = byId.get(el.containerId);
      if (!parent) {
        errors.push(`Text [${el.id}] references missing containerId [${el.containerId}]`);
      } else {
        const listed = (parent.boundElements || []).some(
          (b) => b.id === el.id && b.type === 'text',
        );
        if (!listed) {
          warnings.push(
            `Container [${parent.id}] boundElements is missing text [${el.id}] (run fix-bindings)`,
          );
        }
        if (parent.type === 'rectangle' || parent.type === 'diamond' || parent.type === 'ellipse') {
          const metrics = estimateTextMetrics(
            el.text || '',
            el.fontSize || 16,
            el.lineHeight || 1.25,
            el.fontFamily || 5,
          );
          if (parent.type === 'diamond') {
            const ratio =
              (metrics.width + 12) / Math.max(1, parent.width) +
              (metrics.height + 12) / Math.max(1, parent.height);
            if (ratio > 1.06) {
              warnings.push(
                `Text in diamond [${parent.id}] (${JSON.stringify(el.text)}) may overflow diagonal walls (${Math.round(parent.width)}x${Math.round(parent.height)})`,
              );
            }
          } else if (metrics.width > parent.width - 8 || metrics.height > parent.height - 6) {
            warnings.push(
              `Text in [${parent.id}] (${JSON.stringify(el.text)}) may overflow container (${Math.round(parent.width)}x${Math.round(parent.height)} vs text ${metrics.width}x${metrics.height})`,
            );
          }
        }
      }
    }

    if (el.type === 'arrow' || el.type === 'line') {
      if (!Array.isArray(el.points) || el.points.length < 2) {
        errors.push(`Linear element [${el.id}] must have at least 2 points`);
      }
      for (const side of ['startBinding', 'endBinding']) {
        const binding = el[side];
        if (!binding?.elementId) continue;
        const target = byId.get(binding.elementId);
        if (!target) {
          errors.push(`Arrow [${el.id}] ${side} references missing element [${binding.elementId}]`);
        } else {
          const listed = (target.boundElements || []).some((b) => b.id === el.id);
          if (!listed) {
            warnings.push(
              `Target [${target.id}] boundElements is missing arrow [${el.id}] (run fix-bindings)`,
            );
          }
        }
      }
    }
  }

  const leafShapes = active.filter(
    (el) => el.type === 'rectangle' || el.type === 'diamond' || el.type === 'ellipse',
  );
  for (let i = 0; i < leafShapes.length; i += 1) {
    for (let j = i + 1; j < leafShapes.length; j += 1) {
      const a = leafShapes[i];
      const b = leafShapes[j];
      if (containsBox(a, b) || containsBox(b, a)) continue;
      if (boxesOverlap(a, b, 2)) {
        warnings.push(`Shapes [${a.id}] and [${b.id}] overlap spatially`);
      }
    }
  }

  const arrows = active.filter((el) => el.type === 'arrow' || el.type === 'line');
  for (const arrow of arrows) {
    const pts = (arrow.points || []).map(([px, py]) => [(arrow.x || 0) + px, (arrow.y || 0) + py]);
    const startId = arrow.startBinding?.elementId;
    const endId = arrow.endBinding?.elementId;

    for (const shape of leafShapes) {
      if (shape.id === startId || shape.id === endId) continue;
      if (shape.strokeStyle === 'dashed' && shape.width > 320 && shape.height > 220) continue;

      for (let i = 0; i < pts.length - 1; i += 1) {
        if (segmentIntersectsBoxInterior(pts[i], pts[i + 1], shape, 4)) {
          warnings.push(
            `Arrow [${arrow.id}] crosses through shape [${shape.id}] — add orthogonal waypoints to route around it`,
          );
          break;
        }
      }
    }
  }

  return { errors, warnings };
}

function segmentIntersectsBoxInterior(p1, p2, box, inset = 4) {
  const minX = box.x + inset;
  const maxX = box.x + box.width - inset;
  const minY = box.y + inset;
  const maxY = box.y + box.height - inset;
  if (minX >= maxX || minY >= maxY) return false;

  let t0 = 0;
  let t1 = 1;
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  const checks = [
    [-dx, p1[0] - minX],
    [dx, maxX - p1[0]],
    [-dy, p1[1] - minY],
    [dy, maxY - p1[1]],
  ];

  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-9) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }

  return t0 <= t1;
}

function containsBox(outer, inner) {
  return (
    outer.x <= inner.x &&
    outer.y <= inner.y &&
    outer.x + outer.width >= inner.x + inner.width &&
    outer.y + outer.height >= inner.y + inner.height
  );
}

function boxesOverlap(a, b, margin = 0) {
  return (
    a.x + margin < b.x + b.width &&
    a.x + a.width - margin > b.x &&
    a.y + margin < b.y + b.height &&
    a.y + a.height - margin > b.y
  );
}

function runValidate(args) {
  const { positional, flags } = parseFlags(args);
  const [inputPath] = positional;
  if (!inputPath) throw new Error('Usage: validate <input.excalidraw> [--strict-style]');

  const scene = readJson(inputPath);
  const { errors, warnings } = validateScene(scene, {
    strictStyle: Boolean(flags['strict-style']),
  });

  const report = {
    ok: errors.length === 0,
    errors,
    warnings,
  };
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  if (errors.length > 0) process.exitCode = 1;
}

function fractionalIndex(idx) {
  const digits = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  let n = idx + 1;
  let encoded = '';
  while (n > 0) {
    encoded = digits[n % 62] + encoded;
    n = Math.floor(n / 62);
  }
  const prefixChar = String.fromCharCode(96 + Math.min(25, encoded.length));
  return `${prefixChar}${encoded}`;
}

function normalizeAndFixScene(scene, options = {}) {
  const enforceStrictStyle = Boolean(options.strictStyle);
  const now = Date.now();
  const elements = Array.isArray(scene.elements) ? scene.elements : [];
  const activeById = new Map();

  for (const el of elements) {
    if (!el || el.isDeleted) continue;
    activeById.set(el.id, el);
    el.boundElements = [];
  }

  elements.forEach((el, idx) => {
    if (!el) return;
    el.version = el.version || 1;
    el.versionNonce = el.versionNonce || hashStringToSeed(`${el.id}:nonce:${idx}`);
    el.seed = el.seed || hashStringToSeed(`${el.id}:seed`);
    el.updated = el.updated || now;
    el.groupIds = Array.isArray(el.groupIds) ? el.groupIds : [];
    el.frameId = el.frameId ?? null;
    el.index = el.index || fractionalIndex(idx);
    el.isDeleted = Boolean(el.isDeleted);
    el.link = el.link ?? null;
    el.locked = Boolean(el.locked);
    el.angle = el.angle ?? 0;
    el.opacity = el.opacity ?? 100;
    el.strokeColor = el.strokeColor || DEFAULT_STROKE;
    el.backgroundColor = el.backgroundColor || 'transparent';
    el.fillStyle = el.fillStyle || 'solid';
    el.strokeWidth = el.strokeWidth ?? 1;
    el.strokeStyle = el.strokeStyle || 'solid';
    el.roughness = enforceStrictStyle ? 0 : (el.roughness ?? 0);
    el.roundness = enforceStrictStyle ? null : (el.roundness ?? null);
  });

  for (const el of elements) {
    if (!el || el.isDeleted) continue;

    if (el.type === 'text') {
      if (enforceStrictStyle) {
        el.fontFamily = ALLOWED_STRICT_FONTS.has(el.fontFamily) ? el.fontFamily : 5;
      } else {
        el.fontFamily = el.fontFamily || 5;
      }
      el.originalText = el.text;
      el.lineHeight = el.lineHeight || 1.25;
      el.autoResize = el.autoResize ?? true;
      const metrics = estimateTextMetrics(
        el.text || '',
        el.fontSize || 16,
        el.lineHeight,
        el.fontFamily,
      );
      el.width = el.width || metrics.width;
      el.height = el.height || metrics.height;

      if (el.containerId && activeById.has(el.containerId)) {
        const parent = activeById.get(el.containerId);
        parent.boundElements.push({ id: el.id, type: 'text' });
        if (parent.type === 'rectangle' || parent.type === 'diamond' || parent.type === 'ellipse') {
          el.x = parent.x + (parent.width - el.width) / 2;
          el.y = parent.y + (parent.height - el.height) / 2;
        } else if (parent.type === 'arrow' || parent.type === 'line') {
          const absPts = (parent.points || [[0, 0]]).map(([px, py]) => [parent.x + px, parent.y + py]);
          const [mx, my] = polylineMidpoint(absPts);
          el.x = mx - el.width / 2;
          el.y = my - el.height / 2;
        }
      }
    }

    if (el.type === 'arrow' || el.type === 'line') {
      for (const side of ['startBinding', 'endBinding']) {
        const targetId = el[side]?.elementId;
        if (targetId && activeById.has(targetId)) {
          const target = activeById.get(targetId);
          if (!target.boundElements.some((b) => b.id === el.id)) {
            target.boundElements.push({ id: el.id, type: 'arrow' });
          }
        }
      }
    }
  }

  return {
    type: 'excalidraw',
    version: 2,
    source: 'https://excalidraw.com',
    elements,
    appState: {
      gridSize: 20,
      gridStep: 5,
      gridModeEnabled: false,
      viewBackgroundColor: DEFAULT_BG,
      currentItemRoughness: 0,
      currentItemRoundness: 'sharp',
      currentItemFontFamily: 5,
      ...(scene.appState || {}),
    },
    files: scene.files || {},
  };
}

function runFixBindings(args) {
  const { positional, flags } = parseFlags(args);
  const [inputPath, outputPath] = positional;
  if (!inputPath) {
    throw new Error('Usage: fix-bindings <input.excalidraw> [output.excalidraw] [--strict-style]');
  }

  const scene = readJson(inputPath);
  const fixed = normalizeAndFixScene(scene, {
    strictStyle: Boolean(flags['strict-style']),
  });
  const dest = outputPath || inputPath;
  writeJson(dest, fixed);
  process.stdout.write(`${JSON.stringify({ ok: true, output: path.resolve(dest) })}\n`);
}

function anchorPointOnShape(node, side, targetPoint, gap = 5) {
  const cx = node.x + node.width / 2;
  const cy = node.y + node.height / 2;
  const hw = node.width / 2;
  const hh = node.height / 2;

  if (side === 'top') return { x: cx, y: node.y - gap, fixedPoint: [0.5, 0] };
  if (side === 'bottom') return { x: cx, y: node.y + node.height + gap, fixedPoint: [0.5, 1] };
  if (side === 'left') return { x: node.x - gap, y: cy, fixedPoint: [0, 0.5] };
  if (side === 'right') return { x: node.x + node.width + gap, y: cy, fixedPoint: [1, 0.5] };

  const dx = targetPoint[0] - cx;
  const dy = targetPoint[1] - cy;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.001) return { x: cx, y: node.y + node.height + gap, fixedPoint: [0.5, 1] };

  let scale = 1;
  if (node.type === 'diamond') {
    scale = 1 / (Math.abs(dx) / Math.max(1, hw) + Math.abs(dy) / Math.max(1, hh));
  } else if (node.type === 'ellipse') {
    scale = 1 / Math.hypot(dx / Math.max(1, hw), dy / Math.max(1, hh));
  } else {
    scale = 1 / Math.max(Math.abs(dx) / Math.max(1, hw), Math.abs(dy) / Math.max(1, hh));
  }

  const bx = cx + dx * scale;
  const by = cy + dy * scale;
  const ux = dx / dist;
  const uy = dy / dist;

  return {
    x: bx + ux * gap,
    y: by + uy * gap,
    fixedPoint: [
      Math.min(1, Math.max(0, (bx - node.x) / Math.max(1, node.width))),
      Math.min(1, Math.max(0, (by - node.y) / Math.max(1, node.height))),
    ],
  };
}

function compileSpecToScene(spec) {
  const defaultFontFamily = resolveFontFamilyId(
    spec.defaults?.font ?? spec.defaults?.fontFamily,
    5,
  );
  const defaults = {
    fontFamily: ALLOWED_STRICT_FONTS.has(defaultFontFamily) ? defaultFontFamily : 5,
    fontSize: spec.defaults?.fontSize ?? 16,
    strokeColor: spec.defaults?.strokeColor || DEFAULT_STROKE,
    backgroundColor: spec.defaults?.backgroundColor ?? 'transparent',
    fillStyle: spec.defaults?.fillStyle || 'solid',
    strokeWidth: spec.defaults?.strokeWidth ?? 1,
  };

  const elements = [];
  const resolvedNodes = new Map();

  for (const frame of spec.frames || []) {
    elements.push({
      id: frame.id,
      type: 'frame',
      name: frame.name || frame.label || '',
      x: frame.x,
      y: frame.y,
      width: frame.width,
      height: frame.height,
      strokeColor: '#adb5bd',
      backgroundColor: 'transparent',
      strokeWidth: 1,
      roughness: 0,
      roundness: null,
    });
  }

  for (const rawNode of spec.nodes || []) {
    const id = rawNode.id;
    if (!id) throw new Error('Every node in spec.nodes requires an "id"');

    const isCallout = rawNode.kind === 'callout' || rawNode.type === 'callout';
    const isGroupBox = rawNode.kind === 'group' || rawNode.type === 'group-box';
    const shapeType =
      rawNode.type === 'diamond'
        ? 'diamond'
        : rawNode.type === 'ellipse'
          ? 'ellipse'
          : rawNode.type === 'text'
            ? 'text'
            : 'rectangle';

    const fontSize = rawNode.fontSize ?? defaults.fontSize;
    const requestedFont = resolveFontFamilyId(rawNode.font ?? rawNode.fontFamily, defaults.fontFamily);
    const fontFamily = ALLOWED_STRICT_FONTS.has(requestedFont) ? requestedFont : 5;
    const lineHeight = rawNode.lineHeight ?? 1.25;
    const labelText = rawNode.label ?? rawNode.text ?? '';
    const metrics = estimateTextMetrics(labelText, fontSize, lineHeight, fontFamily);

    if (shapeType === 'text') {
      const w = rawNode.width ?? Math.max(20, metrics.width);
      const h = rawNode.height ?? Math.max(20, metrics.height);
      const x = rawNode.cx !== undefined ? rawNode.cx - w / 2 : (rawNode.x ?? 0);
      const y = rawNode.cy !== undefined ? rawNode.cy - h / 2 : (rawNode.y ?? 0);

      const textEl = {
        id,
        type: 'text',
        x,
        y,
        width: w,
        height: h,
        text: labelText,
        fontSize,
        fontFamily,
        lineHeight,
        textAlign: rawNode.textAlign || 'center',
        verticalAlign: 'top',
        strokeColor: rawNode.strokeColor || defaults.strokeColor,
        roughness: 0,
        roundness: null,
        containerId: null,
      };
      elements.push(textEl);
      resolvedNodes.set(id, textEl);
      continue;
    }

    let autoW = Math.max(120, metrics.width + 36);
    let autoH = Math.max(44, metrics.height + 24);
    if (shapeType === 'diamond') {
      autoW = Math.max(148, Math.ceil((metrics.width + 22) * 1.88));
      autoH = Math.max(104, Math.ceil((metrics.height + 20) * 1.98));
    } else if (isCallout) {
      autoW = Math.max(160, metrics.width + 36);
      autoH = Math.max(64, metrics.height + 28);
    }

    const width = rawNode.width ? Math.max(rawNode.width, isGroupBox ? rawNode.width : autoW) : autoW;
    const height = rawNode.height
      ? Math.max(rawNode.height, isGroupBox ? rawNode.height : autoH)
      : autoH;
    const x = rawNode.cx !== undefined ? rawNode.cx - width / 2 : (rawNode.x ?? 0);
    const y = rawNode.cy !== undefined ? rawNode.cy - height / 2 : (rawNode.y ?? 0);

    const strokeStyle =
      rawNode.strokeStyle || (isCallout || isGroupBox ? 'dashed' : 'solid');

    const shapeEl = {
      id,
      type: shapeType,
      x,
      y,
      width,
      height,
      strokeColor: rawNode.strokeColor || defaults.strokeColor,
      backgroundColor: rawNode.backgroundColor ?? defaults.backgroundColor,
      fillStyle: rawNode.fillStyle || defaults.fillStyle,
      strokeWidth: rawNode.strokeWidth ?? defaults.strokeWidth,
      strokeStyle,
      roughness: 0,
      roundness: null,
      frameId: rawNode.frameId ?? null,
    };
    elements.push(shapeEl);
    resolvedNodes.set(id, shapeEl);

    if (labelText) {
      if (isGroupBox) {
        elements.push({
          id: `${id}__title`,
          type: 'text',
          x: x + 14,
          y: y + 10,
          width: metrics.width,
          height: metrics.height,
          text: labelText,
          fontSize: rawNode.fontSize ?? fontSize,
          fontFamily,
          lineHeight,
          textAlign: 'left',
          verticalAlign: 'top',
          strokeColor: rawNode.strokeColor || defaults.strokeColor,
          roughness: 0,
          roundness: null,
          containerId: null,
          frameId: rawNode.frameId ?? null,
        });
      } else {
        elements.push({
          id: `${id}__label`,
          type: 'text',
          x: x + (width - metrics.width) / 2,
          y: y + (height - metrics.height) / 2,
          width: metrics.width,
          height: metrics.height,
          text: labelText,
          fontSize,
          fontFamily,
          lineHeight,
          textAlign: rawNode.textAlign || 'center',
          verticalAlign: rawNode.verticalAlign || 'middle',
          strokeColor: rawNode.textColor || rawNode.strokeColor || defaults.strokeColor,
          roughness: 0,
          roundness: null,
          containerId: id,
          frameId: rawNode.frameId ?? null,
        });
      }
    }
  }

  (spec.edges || []).forEach((edge, idx) => {
    const id = edge.id || `edge_${idx + 1}`;
    const fromNode = edge.from ? resolvedNodes.get(edge.from) : null;
    const toNode = edge.to ? resolvedNodes.get(edge.to) : null;

    if (edge.from && !fromNode) {
      throw new Error(`Edge [${id}] references unknown "from" node: ${edge.from}`);
    }
    if (edge.to && !toNode) {
      throw new Error(`Edge [${id}] references unknown "to" node: ${edge.to}`);
    }

    const waypoints = Array.isArray(edge.waypoints) ? edge.waypoints : [];
    const fromCenter = fromNode
      ? [fromNode.x + fromNode.width / 2, fromNode.y + fromNode.height / 2]
      : edge.startPoint || [0, 0];
    const toCenter = toNode
      ? [toNode.x + toNode.width / 2, toNode.y + toNode.height / 2]
      : edge.endPoint || [100, 0];

    const firstTarget = waypoints.length > 0 ? waypoints[0] : toCenter;
    const lastSource = waypoints.length > 0 ? waypoints[waypoints.length - 1] : fromCenter;

    const startGap = edge.fromGap ?? 5;
    const endGap = edge.toGap ?? 5;

    const startAnchor = fromNode
      ? anchorPointOnShape(fromNode, edge.fromSide || 'auto', firstTarget, startGap)
      : { x: fromCenter[0], y: fromCenter[1], fixedPoint: null };
    const endAnchor = toNode
      ? anchorPointOnShape(toNode, edge.toSide || 'auto', lastSource, endGap)
      : { x: toCenter[0], y: toCenter[1], fixedPoint: null };

    const absPoints = [[startAnchor.x, startAnchor.y], ...waypoints, [endAnchor.x, endAnchor.y]];
    const originX = absPoints[0][0];
    const originY = absPoints[0][1];
    const relPoints = absPoints.map(([px, py]) => [px - originX, py - originY]);

    let minRx = 0;
    let maxRx = 0;
    let minRy = 0;
    let maxRy = 0;
    for (const [rx, ry] of relPoints) {
      if (rx < minRx) minRx = rx;
      if (rx > maxRx) maxRx = rx;
      if (ry < minRy) minRy = ry;
      if (ry > maxRy) maxRy = ry;
    }

    const isLineOnly = edge.type === 'line' || edge.endArrowhead === null;
    const arrowEl = {
      id,
      type: edge.type === 'line' ? 'line' : 'arrow',
      x: originX,
      y: originY,
      width: maxRx - minRx,
      height: maxRy - minRy,
      points: relPoints,
      strokeColor: edge.strokeColor || defaults.strokeColor,
      backgroundColor: 'transparent',
      strokeWidth: edge.strokeWidth ?? defaults.strokeWidth,
      strokeStyle: edge.strokeStyle || edge.style || 'solid',
      roughness: 0,
      roundness: null,
      elbowed: Boolean(edge.elbowed),
      startBinding:
        fromNode && startAnchor.fixedPoint
          ? {
              elementId: fromNode.id,
              mode: 'orbit',
              fixedPoint: startAnchor.fixedPoint,
            }
          : null,
      endBinding:
        toNode && endAnchor.fixedPoint
          ? {
              elementId: toNode.id,
              mode: 'orbit',
              fixedPoint: endAnchor.fixedPoint,
            }
          : null,
      startArrowhead: edge.startArrowhead ?? null,
      endArrowhead: isLineOnly ? null : (edge.endArrowhead || 'arrow'),
    };
    elements.push(arrowEl);

    if (edge.label) {
      const labelFontSize = edge.fontSize ?? Math.max(13, defaults.fontSize - 2);
      const requestedEdgeFont = resolveFontFamilyId(
        edge.font ?? edge.fontFamily,
        defaults.fontFamily,
      );
      const edgeFontFamily = ALLOWED_STRICT_FONTS.has(requestedEdgeFont) ? requestedEdgeFont : 5;
      const labelMetrics = estimateTextMetrics(edge.label, labelFontSize, 1.25, edgeFontFamily);
      const [mx, my] = polylineMidpoint(absPoints);
      elements.push({
        id: `${id}__label`,
        type: 'text',
        x: mx - labelMetrics.width / 2,
        y: my - labelMetrics.height / 2,
        width: labelMetrics.width,
        height: labelMetrics.height,
        text: edge.label,
        fontSize: labelFontSize,
        fontFamily: edgeFontFamily,
        lineHeight: 1.25,
        textAlign: 'center',
        verticalAlign: 'middle',
        strokeColor: edge.strokeColor || defaults.strokeColor,
        roughness: 0,
        roundness: null,
        containerId: id,
      });
    }
  });

  return normalizeAndFixScene(
    {
      elements,
      appState: {
        viewBackgroundColor: spec.backgroundColor || DEFAULT_BG,
      },
    },
    { strictStyle: true },
  );
}

function runCompile(args) {
  const { positional } = parseFlags(args);
  const [specPath, outputPath] = positional;
  if (!specPath || !outputPath) {
    throw new Error('Usage: compile <spec.json> <output.excalidraw>');
  }

  const spec = readJson(specPath);
  const scene = compileSpecToScene(spec);
  writeJson(outputPath, scene);
  const { errors, warnings } = validateScene(scene, { strictStyle: true });
  process.stdout.write(
    `${JSON.stringify({ ok: errors.length === 0, output: path.resolve(outputPath), elementsCount: scene.elements.length, errors, warnings })}\n`,
  );
  if (errors.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
