import { lineAt, lineOf } from '../context.js';
import type { Finding, ProjectContext, Rule, SourceFile } from '../types.js';
import { plistStringArray } from './_shared/plist-text.js';

/**
 * A WidgetKit extension runs in its own process. It only sees the app's data
 * through a shared App Group container, so both targets must declare the same
 * group and both sides of the code must use it. A static widget (no shared data)
 * needs none of this. Everything here is read from source and plist text; nothing
 * is built, signed or run.
 */

const SKIP = ['dist', 'android', 'public'];
const FILES = /(\.(swift|m|ts|tsx|js|jsx|entitlements)|^Info\.plist)$/;
const CODE = /\.(swift|m|ts|tsx|js|jsx)$/;
const TEST_FILE = /\.test\.|\.spec\./;
const WIDGET_MARK = /com\.apple\.widgetkit-extension/;
const SHARED_DATA = /suiteName|containerURL\(forSecurityApplicationGroupIdentifier|["']group\./;
const GROUP_KEY = 'com.apple.security.application-groups';
const GROUP_LITERAL = /["'`](group\.[A-Za-z0-9.\-_]+)["'`]/g;
const RELOAD = /reloadAllTimelines|reloadTimelines\(ofKind/;

interface Literal { group: string; file: string; text: string; index: number }

const dirOf = (p: string) => p.split('/').slice(0, -1).join('/');
const inside = (dir: string, path: string) => dir === '' || path.startsWith(`${dir}/`);

function literals(files: SourceFile[]): Literal[] {
  const out: Literal[] = [];
  for (const f of files) {
    for (const m of f.text.matchAll(GROUP_LITERAL)) out.push({ group: m[1]!, file: f.path, text: f.text, index: m.index ?? 0 });
  }
  return out;
}

const groupsOf = (files: SourceFile[]) => new Set(files.flatMap((f) => plistStringArray(f.text, GROUP_KEY)));

export const iosWidgetConfig: Rule = {
  id: 'ios/widget-config',
  title: 'WidgetKit extension and app share one App Group',
  category: 'platform',
  severity: 'error',
  references: ['Apple: Configuring App Groups', 'Apple: Keeping a widget up to date (WidgetCenter)'],
  rationale:
    'A widget is a separate process. It reads the app\'s data only through a shared App Group container, so the app and the widget must declare the same group ' +
    'in their entitlements, use the same suite name in code, and the app must ask WidgetKit to reload after it writes. ' +
    'If any link is missing the widget builds and installs but shows its empty state.',

  applies(ctx) {
    return findWidgetDirs(ctx).length > 0 || 'no WidgetKit extension';
  },

  check(ctx) {
    const findings: Finding[] = [];
    const add = (f: Omit<Finding, 'ruleId' | 'severity'>) => findings.push({ ruleId: this.id, severity: this.severity, ...f });
    const files = ctx.files(['.'], FILES, { skip: SKIP }).filter((f) => !f.path.split('/').some((s) => s.startsWith('.')));
    const widgetDirs = findWidgetDirs(ctx);
    const inWidget = (p: string) => widgetDirs.some((d) => inside(d, p));
    const notes = [`widget extension(s): ${widgetDirs.map((d) => d || '.').join(', ')}`];

    // A widget that reads no shared data (launcher/shortcut widget) needs no App Group.
    const widgetCode = files.filter((f) => inWidget(f.path) && /\.(swift|m)$/.test(f.path)).map((f) => f.text).join('\n');
    if (!SHARED_DATA.test(widgetCode)) {
      notes.push('static widget (reads no shared data): no App Group needed');
      return { findings, notes };
    }

    // Entitlements: widget and app share one App Group.
    const ent = files.filter((f) => f.path.endsWith('.entitlements'));
    const widgetGroups = groupsOf(ent.filter((f) => inWidget(f.path)));
    const appGroups = groupsOf(ent.filter((f) => !inWidget(f.path)));
    const shared = [...widgetGroups].filter((g) => appGroups.has(g));
    const widgetEnt = ent.find((f) => inWidget(f.path))?.path;
    const appEnt = ent.find((f) => !inWidget(f.path))?.path;
    if (!widgetGroups.size) {
      add({ file: widgetEnt, message: 'WIDGET-NO-APP-GROUP the widget entitlements declare no App Group', fix: 'Add the App Groups capability to the widget target (group.<bundle id>).' });
    }
    if (!appGroups.size) {
      add({ file: appEnt, message: 'APP-NO-APP-GROUP the app entitlements declare no App Group', fix: 'Add the same App Groups capability to the app target.' });
    }
    if (widgetGroups.size && appGroups.size && !shared.length) {
      add({ file: widgetEnt, message: `GROUP-MISMATCH the app and the widget use different App Groups (app: ${[...appGroups]} / widget: ${[...widgetGroups]})`, fix: 'Put the same group identifier in both entitlements files.' });
    }

    // Code: both sides use the shared group.
    const code = files.filter((f) => CODE.test(f.path) && !TEST_FILE.test(f.path));
    const widgetLits = literals(code.filter((f) => inWidget(f.path)));
    const appLits = literals(code.filter((f) => !inWidget(f.path)));
    const bad = [...widgetLits, ...appLits].filter((l) => !shared.includes(l.group));
    if (bad.length) {
      const first = bad[0]!;
      add({
        file: first.file, line: lineOf(first.text, first.index), evidence: lineAt(first.text, first.index),
        message: `GROUP-NOT-IN-ENTITLEMENTS code uses a group that is not in both entitlements files: ${[...new Set(bad.map((l) => l.group))].join(', ')}`,
        fix: 'Make the group name in code and in both entitlements files identical.',
      });
    }
    if (shared.length && !widgetLits.some((l) => shared.includes(l.group))) {
      add({ file: widgetEnt, message: 'WIDGET-NOT-READING-GROUP widget code never opens the shared group', fix: `Read the data with UserDefaults(suiteName: "${shared[0]}").` });
    }
    if (shared.length && !appLits.some((l) => shared.includes(l.group))) {
      add({ file: appEnt, message: 'APP-NOT-WRITING-GROUP the app side never writes to the shared group', fix: 'Write the data with the same suiteName and then call WidgetCenter.shared.reloadAllTimelines().' });
    }
    if (!code.some((f) => !inWidget(f.path) && RELOAD.test(f.text))) {
      add({ message: 'NO-TIMELINE-RELOAD the app never asks WidgetKit to reload after writing data', fix: 'Call WidgetCenter.shared.reloadAllTimelines() after each write to the shared group.' });
    }
    if (shared.length) notes.push(`shared App Group: ${shared.join(', ')}`);
    return { findings, notes };
  },
};

/** Directories holding an Info.plist that declares a WidgetKit extension ('' = project root). */
function findWidgetDirs(ctx: ProjectContext): string[] {
  return ctx.files(['.'], /^Info\.plist$/, { skip: SKIP })
    .filter((f) => !f.path.split('/').some((s) => s.startsWith('.')) && WIDGET_MARK.test(f.text))
    .map((f) => dirOf(f.path));
}
