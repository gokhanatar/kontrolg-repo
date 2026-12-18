#!/usr/bin/env node
/**
 * leak-check — blocks a push that would publish secrets or private identifiers.
 *
 * Two pattern sources:
 *   1. Generic secret shapes (committed below): private keys, cloud tokens, absolute home paths.
 *   2. An optional local denylist: one case-insensitive regex per line in $KONTROLG_DENYLIST
 *      or ~/.config/kontrolg/denylist.txt. It is kept out of the repository so project-specific
 *      terms are never committed.
 *
 * Modes:
 *   node scripts/leak-check.mjs              scan tracked + staged files in the working tree
 *   node scripts/leak-check.mjs --range A..B scan the patch text of every commit in a range
 *
 * Exit: 0 clean · 2 leak found · 1 tool error. The last line is always `RESULT: …`.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const GENERIC = [
  ['private key block', /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/],
  ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['GitHub token', /\bgh[pousr]_[A-Za-z0-9]{36,}\b/],
  ['Stripe live key', /\b[sr]k_live_[A-Za-z0-9]{16,}\b/],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['Slack token', /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/],
  ['App Store Connect key file', /AuthKey_[A-Z0-9]{10}\.p8/],
  ['absolute home path', /\/(?:Users|home)\/(?!runner\b|user\b|you\b|me\b|<)[a-z][\w.-]+\//],
];

// Files that legitimately contain secret-shaped strings (detection rules and their fixtures).
const ALLOW_GENERIC = [/^test\/fixtures\//, /^scripts\/leak-check\.mjs$/];

function loadDenylist() {
  const file = process.env.KONTROLG_DENYLIST || path.join(os.homedir(), '.config/kontrolg/denylist.txt');
  if (!fs.existsSync(file)) return { file, patterns: [] };
  const patterns = fs.readFileSync(file, 'utf8').split('\n')
    .map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
    .map((src) => [`denylist: ${src}`, new RegExp(src, 'i')]);
  return { file, patterns };
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });

function scanText(label, text, deny, generic, hits) {
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    for (const [name, re] of [...(generic ? GENERIC : []), ...deny]) {
      if (re.test(line)) hits.push(`${label}:${i + 1}  [${name}]  ${line.trim().slice(0, 100)}`);
    }
  });
}

function main() {
  const { file, patterns: deny } = loadDenylist();
  const hits = [];
  const rangeIdx = process.argv.indexOf('--range');
  if (rangeIdx > -1) {
    const range = process.argv[rangeIdx + 1];
    const commits = git('rev-list', range).split('\n').filter(Boolean);
    for (const c of commits) {
      const msg = git('log', '-1', '--format=%B', c);
      scanText(`${c.slice(0, 8)} message`, msg, deny, true, hits);
      const files = git('diff-tree', '--no-commit-id', '--name-only', '-r', c).split('\n').filter(Boolean);
      for (const f of files) {
        let added = '';
        try { added = git('show', '--format=', '--unified=0', c, '--', f).split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')).join('\n'); } catch { continue; }
        scanText(`${c.slice(0, 8)} ${f}`, added, deny, !ALLOW_GENERIC.some((re) => re.test(f)), hits);
      }
    }
    console.log(`  • ${commits.length} commit(s) scanned in ${range}`);
  } else {
    const files = [...new Set(git('ls-files', '--cached', '--others', '--exclude-standard').split('\n').filter(Boolean))];
    for (const f of files) {
      if (!fs.existsSync(f) || fs.statSync(f).size > 2_000_000) continue;
      scanText(f, fs.readFileSync(f, 'utf8'), deny, !ALLOW_GENERIC.some((re) => re.test(f)), hits);
    }
    console.log(`  • ${files.length} file(s) scanned`);
  }
  console.log(`  • local denylist: ${deny.length ? `${deny.length} pattern(s) from ${file}` : 'none found (generic patterns only)'}`);
  for (const h of hits.slice(0, 80)) console.log(`  ✗ ${h}`);
  if (hits.length > 80) console.log(`  … ${hits.length - 80} more`);
  if (hits.length) { console.log(`\n✗ RESULT: FAIL — ${hits.length} possible leak(s). Do not push.`); process.exit(2); }
  console.log('\n✓ RESULT: PASS — no secrets or private identifiers found');
}

try { main(); } catch (e) { console.log(`\n✗ RESULT: ERROR — ${e.message}`); process.exit(1); }
