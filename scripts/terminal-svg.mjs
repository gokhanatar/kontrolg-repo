#!/usr/bin/env node
/**
 * terminal-svg — renders real terminal output (with ANSI colours) as a static SVG.
 *
 *   FORCE_COLOR=1 node dist/cli.js scan examples/demo-app | node scripts/terminal-svg.mjs \
 *     --title "kontrolg scan examples/demo-app" > docs/assets/scan.svg
 *
 * The README image is generated from an actual run, never drawn by hand, so it
 * cannot drift from what the tool prints. No fonts or images are fetched.
 */
import fs from 'node:fs';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const title = arg('--title', 'kontrolg');
const maxCols = Number(arg('--cols', '104'));

const PALETTE = {
  fg: '#d6deeb', bg: '#0b1020', chrome: '#151b2e', muted: '#7f8aa3',
  31: '#ff6b81', 32: '#3ddc97', 33: '#ffcc66', 36: '#6cc7ff', 90: '#7f8aa3',
};
const CHAR_W = 8.75; // conservative: wider than Menlo/SF Mono at 14px, so text never touches the edge
const LINE_H = 20;
const PAD = 22;
const TOP = 46;

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function parse(line) {
  const spans = [];
  let colour = null;
  let buf = '';
  const re = /\x1b\[(\d+)m/g;
  let last = 0;
  let m;
  while ((m = re.exec(line))) {
    buf += line.slice(last, m.index);
    if (buf) spans.push({ text: buf, colour });
    buf = '';
    colour = m[1] === '0' ? null : Number(m[1]);
    last = re.lastIndex;
  }
  buf += line.slice(last);
  if (buf) spans.push({ text: buf, colour });
  return spans;
}

function clip(spans) {
  let left = maxCols;
  const out = [];
  for (const s of spans) {
    if (left <= 0) break;
    const chars = [...s.text];
    if (chars.length > left) { out.push({ ...s, text: `${chars.slice(0, left - 1).join('')}…` }); left = 0; }
    else { out.push(s); left -= chars.length; }
  }
  return out;
}

const input = fs.readFileSync(0, 'utf8').replace(/\s+$/, '');
const lines = input.split('\n').map((l) => clip(parse(l)));
const width = Math.ceil(PAD * 2 + maxCols * CHAR_W);
const height = TOP + lines.length * LINE_H + PAD;

const body = lines.map((spans, i) => {
  const y = TOP + (i + 1) * LINE_H - 5;
  const tspans = spans.map((s) => {
    const fill = s.colour && PALETTE[s.colour] ? PALETTE[s.colour] : PALETTE.fg;
    return `<tspan fill="${fill}">${esc(s.text)}</tspan>`;
  }).join('');
  return `  <text x="${PAD}" y="${y}" xml:space="preserve">${tspans}</text>`;
}).join('\n');

process.stdout.write(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">
  <rect width="${width}" height="${height}" rx="12" fill="${PALETTE.bg}"/>
  <rect width="${width}" height="34" rx="12" fill="${PALETTE.chrome}"/>
  <rect y="22" width="${width}" height="12" fill="${PALETTE.chrome}"/>
  <circle cx="20" cy="17" r="6" fill="#ff5f57"/><circle cx="40" cy="17" r="6" fill="#febc2e"/><circle cx="60" cy="17" r="6" fill="#28c840"/>
  <text x="${width / 2}" y="22" text-anchor="middle" fill="${PALETTE.muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="12.5">${esc(title)}</text>
  <g font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace" font-size="14">
${body}
  </g>
</svg>
`);
