import { lineAt, lineOf } from '../context.js';
import type { Finding, Rule } from '../types.js';

/**
 * Bottom sheets and modals break in three ways that only show on a phone: the dialog renders inside a
 * scrolling screen instead of at the document body, an effect that calls .focus() re-runs on every render
 * and steals focus from the input being typed in, and a dialog has no way to close. These are the static
 * source checks. Nothing is rendered, tapped or measured.
 */

const SKIP = ['dist', 'www', 'ios', 'android', 'qa'];
const CODE = /\.(tsx|jsx|ts|js|vue|svelte)$/;
const TEST_FILE = /\.(test|spec)\./;

/** Text from the "(" at `open` to its matching ")" (strings and template literals skipped). */
function balanced(s: string, open: number): string | null {
  let d = 0;
  let q: string | null = null;
  for (let i = open; i < s.length && i < open + 4000; i++) {
    const c = s[i]!;
    if (q) {
      if (c === '\\') i++;
      else if (c === q) q = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { q = c; continue; }
    if (c === '(') d++;
    else if (c === ')' && --d === 0) return s.slice(open, i + 1);
  }
  return null;
}

export const layoutSheetFocus: Rule = {
  id: 'layout/sheet-focus',
  title: 'Dialogs and sheets use a portal, keep input focus and can be closed',
  category: 'layout',
  severity: 'error',
  references: ['WAI-ARIA Authoring Practices: Dialog (Modal)', 'App Store 2.1 (App Completeness)'],
  rationale:
    'A dialog rendered inside a scrolling screen makes iOS scroll the screen instead of the dialog, so its bottom button ends up off screen. ' +
    'A focus effect that depends on a callback prop re-runs on every parent render and steals focus from the text field being typed in. ' +
    'A dialog with no close path traps the user. All three work in a desktop browser and fail on a phone.',

  applies(ctx) {
    return sources(ctx).length > 0 || 'no web sources (tsx, jsx, ts, js, vue, svelte)';
  },

  check(ctx) {
    const findings: Finding[] = [];
    let dialogs = 0;
    for (const f of sources(ctx)) {
      const s = f.text;
      const add = (index: number, message: string, fix: string) =>
        findings.push({ ruleId: this.id, severity: this.severity, file: f.path, line: lineOf(s, index), evidence: lineAt(s, index), message, fix });

      // Focus effect, in every file.
      const re = /use(?:Layout)?Effect\(/g;
      for (let m = re.exec(s); m; m = re.exec(s)) {
        const call = balanced(s, m.index + m[0].length - 1);
        if (!call || !/\.focus\(/.test(call)) continue;
        // deps = the last top-level "[...]" argument after the callback
        const dm = /,\s*\[([^\]]*)\]\s*\)$/.exec(call);
        const deps = dm ? dm[1] : undefined;
        if (deps === undefined) {
          add(m.index, 'FOCUS-EFFECT-NO-DEPS the effect that calls .focus() has no dependency array, so it runs on every render and steals focus', 'Use useEffect(() => { box.current?.focus(); }, []).');
        } else if (/\bon[A-Z]\w*|\bclose\b|\bonClose\b|\bhandler\b|\bcallback\b/.test(deps)) {
          add(m.index, `FOCUS-EFFECT-CALLBACK-DEP the effect that calls .focus() depends on a callback [${deps.trim()}]; a parent passes a new function on every render, so focus is taken from the text field`, 'Keep the callback in a ref and use an empty dependency array for the focus effect.');
        }
      }

      // role="dialog" component.
      const roleIdx = s.search(/role=["']dialog["']|role=["']alertdialog["']/);
      if (roleIdx < 0) continue;
      dialogs++;
      const nativeDialog = /<dialog[\s>]/.test(s) && /showModal\(/.test(s);
      if (!/createPortal|<Portal|Teleport|teleport/.test(s) && !nativeDialog) {
        add(roleIdx, 'DIALOG-NO-PORTAL the dialog is not moved to <body> with a portal, so it stays inside the scrolling screen: iOS scrolls the screen, not the dialog, and the bottom button can end up off screen', 'Render it with createPortal(..., document.body), or use a native <dialog> with showModal().');
      }
      const hasClose = /onClick=\{\s*(?:\(\)\s*=>\s*)?(?:props\.)?on(?:Close|Dismiss|Cancel)|Escape|onCancel|aria-label=\{?[^>]{0,40}(close|kapat)/i.test(s);
      if (!hasClose) {
        add(roleIdx, 'DIALOG-NO-CLOSE no way to close the dialog was found (backdrop click, Escape or a close button)', 'Add a close button with an accessible label, close on Escape and on a backdrop tap.');
      }
    }
    return { findings, notes: [`${dialogs} dialog component(s) found`] };
  },
};

function sources(ctx: Parameters<Rule['applies']>[0]) {
  const root = ctx.exists('src') ? 'src' : '.';
  return ctx.files([root], CODE, { skip: SKIP }).filter((f) => !TEST_FILE.test(f.path.split('/').pop()!) && !f.path.split('/').some((s) => s.startsWith('.')));
}
