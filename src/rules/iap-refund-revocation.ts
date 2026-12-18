import { lineAt, lineOf } from '../context.js';
import type { Finding, ProjectContext, Rule, SourceFile } from '../types.js';
import { jsSources } from './_shared/iap-sources.js';

/**
 * A refunded or revoked purchase must stop granting access. Checks the native
 * listener (iOS), the JS ownership logic, the re-check on app resume and the
 * tests that prove it. RevenueCat handles refunds inside its SDK and is exempt
 * from the native and ownership checks.
 */

const APP_DIR = 'ios/App/App';
const SWIFT_SKIP = ['android', 'dist'];
const STORE_CALL = /getPurchases\s*\(|getCustomerInfo\s*\(|restorePurchases\s*\(|store\.when\s*\(/;
const SELLS_DEP = /native-purchases|purchases-capacitor|cordova-plugin-purchase|in-app-purchase|revenuecat/i;

const swiftFiles = (ctx: ProjectContext) => ctx.files([APP_DIR], /\.swift$/, { skip: SWIFT_SKIP });
const depNames = (ctx: ProjectContext) => Object.keys(ctx.deps);

type Emit = (f: Omit<Finding, 'ruleId' | 'severity'>) => void;

function scanIos(ctx: ProjectContext, emit: Emit, usesRevenueCat: boolean): void {
  const swift = swiftFiles(ctx);
  const cfg = ctx.readJson<{ packageClassList?: unknown }>(`${APP_DIR}/capacitor.config.json`);
  const pkgList = Array.isArray(cfg?.packageClassList) ? (cfg.packageClassList as string[]) : [];
  const allSwift = swift.map((f) => f.text).join('\n');
  const isRegistered = (cls: string) =>
    pkgList.includes(cls) || new RegExp(`registerPluginInstance\\(\\s*${cls}\\s*\\(`).test(allSwift);

  const plugins: Array<{ cls: string; src: string }> = [];
  for (const f of swift) {
    for (const m of f.text.matchAll(/class\s+(\w+)\s*:\s*CAPPlugin\s*,\s*CAPBridgedPlugin/g)) {
      const cls = m[1]!;
      plugins.push({ cls, src: f.text });
      if (!isRegistered(cls)) {
        emit({
          file: f.path,
          line: lineOf(f.text, m.index ?? 0),
          evidence: lineAt(f.text, m.index ?? 0),
          message: `R1 plugin ${cls} is not registered with the Capacitor bridge, so calls from JS silently fail`,
          fix: `In a CAPBridgeViewController subclass add capacitorDidLoad() { bridge?.registerPluginInstance(${cls}()) }, or list ${cls} in packageClassList.`,
        });
      }
    }
  }
  if (usesRevenueCat) return;

  const revSwift = swift.filter((f) => /Transaction\.updates/.test(f.text) && /revocationDate/.test(f.text));
  if (!revSwift.length) {
    emit({
      message: 'R2 no refund/revocation path: no Swift code combines a Transaction.updates listener with revocationDate, so a refunded user stays Pro',
      fix: 'Add a Task that iterates Transaction.updates and, when transaction.revocationDate != nil, removes the entitlement and notifies JS.',
    });
    return;
  }
  const live = revSwift.some((f) => {
    const owners = plugins.filter((x) => x.src === f.text).map((x) => x.cls);
    return owners.length ? owners.some(isRegistered) : true; // outside a plugin class (AppDelegate etc.) it runs
  });
  if (!live) {
    emit({
      file: revSwift[0]!.path,
      message: `R3 the plugin that reads revocationDate is not registered (${revSwift.map((f) => f.path).join(', ')}), so the listener never starts`,
      fix: 'Register the plugin class with the bridge (see R1) or start the listener from AppDelegate.',
    });
  }
}

function checkNativePurchases(emit: Emit, iapFiles: SourceFile[], code: SourceFile[]): void {
  for (const f of iapFiles) {
    for (const m of f.text.matchAll(/getPurchases\s*\(([^)]*)\)/g)) {
      if (/onlyCurrentEntitlements\s*:\s*true/.test(m[1]!)) continue;
      emit({
        file: f.path,
        line: lineOf(f.text, m.index ?? 0),
        evidence: lineAt(f.text, m.index ?? 0),
        message: `J1 getPurchases(${m[1]!.trim().slice(0, 60)}) without onlyCurrentEntitlements: true. On iOS this reads Transaction.all, which includes refunded purchases`,
        fix: 'Pass onlyCurrentEntitlements: true to every getPurchases call.',
      });
    }
  }
  const all = code.map((f) => f.text).join('\n');
  if (!/!\s*[\w?.]*revocationDate\b|revocationDate\s*===?\s*(null|undefined)|revocationDate\s*==\s*null/.test(all)) {
    emit({
      message: 'J2 the ownership check does not exclude refunds: no `!purchase.revocationDate` test, so a refunded purchase unlocks Pro',
      fix: 'Filter purchases with `!p.revocationDate` before granting the entitlement.',
    });
  }
  if (!/purchaseState\s*===?\s*['"]?1['"]?|PurchaseState\.PURCHASED/.test(all)) {
    emit({
      message: "J2 no Android ownership check: `purchaseState === '1'` is missing, so a pending or refunded purchase unlocks Pro",
      fix: "Require purchase.purchaseState === '1' (purchased) on Android before granting the entitlement.",
    });
  }
}

function checkResume(emit: Emit, iapFiles: SourceFile[], code: SourceFile[], usesRevenueCat: boolean): void {
  const loaders = new Set<string>();
  for (const f of iapFiles) {
    for (const m of f.text.matchAll(/export\s+(?:async\s+)?function\s+(\w+)|export\s+const\s+(\w+)\s*=/g)) loaders.add((m[1] || m[2])!);
  }
  const resumeRe = /appStateChange|visibilitychange|addListener\(\s*['"]resume['"]|addEventListener\(\s*['"]resume['"]/;
  const ok = code.some((f) => {
    if (usesRevenueCat && /addCustomerInfoUpdateListener/.test(f.text)) return true;
    // The Pro re-read must sit IN the resume handler: a resume listener for something
    // else plus a start-up-only load does not count.
    for (const m of f.text.matchAll(new RegExp(resumeRe.source, 'g'))) {
      const idx = m.index ?? 0;
      const win = f.text.slice(Math.max(0, idx - 500), idx + 300);
      if (STORE_CALL.test(win) || [...loaders].some((n) => new RegExp(`\\b${n}\\s*\\(`).test(win))) return true;
    }
    return false;
  });
  if (!ok) {
    emit({
      message: `J3 entitlement is not re-read when the app returns to the foreground; a refund has no effect until the app is restarted (loaders seen: ${[...loaders].slice(0, 4).join(', ') || 'none'})`,
      fix: 'In the appStateChange/visibilitychange handler call the function that reads the entitlement, throttled (e.g. every 10 minutes). If the store is unreachable keep the cached value.',
    });
  }
}

function checkTests(ctx: ProjectContext, emit: Emit, notes: string[], tests: SourceFile[], sellsSubs: boolean): void {
  const refundTests = tests.filter((f) => /revocationDate/.test(f.text));
  const offlineTests = tests.filter((f) => /getPurchases/.test(f.text) && /mockRejectedValue|rejects|throw\s+new|Promise\.reject/.test(f.text));
  if (!refundTests.length) {
    emit({
      message: 'J4a no test proves that a refunded purchase (revocationDate set) does not unlock Pro',
      fix: 'Add a test (e.g. src/iap.test.ts) that feeds a purchase with revocationDate set and asserts the entitlement stays locked.',
    });
  }
  if (!offlineTests.length) {
    emit({
      message: 'J4b no test proves that a stored Pro entitlement survives an unreachable store (getPurchases rejects)',
      fix: 'Mock getPurchases with mockRejectedValue and assert a previously cached entitlement stays active.',
    });
  }
  if (sellsSubs && offlineTests.length && !offlineTests.some((f) => /expirationDate/.test(f.text))) {
    emit({
      message: 'J4c the offline test covers lifetime purchases only, but subscriptions are sold: a subscriber would lose Pro without a connection',
      fix: 'Add an offline test with a subscription (expirationDate in the future) and assert Pro stays active until it expires.',
    });
  }
  const toRun = [...new Set([...refundTests, ...offlineTests].map((f) => f.path))];
  if (!toRun.length) return;
  if (!('vitest' in ctx.deps)) {
    emit({ message: 'J5 vitest is not installed, so the refund and offline tests cannot run', fix: 'Run: npm i -D vitest' });
    return;
  }
  if (!ctx.runTests) {
    notes.push('refund tests found but not executed (run with --run-tests)');
    return;
  }
  const r = ctx.runTests(toRun);
  if (!r.ok) {
    emit({
      message: `J5 refund/offline tests failed (${r.summary || 'non-zero exit'})`,
      fix: `Run npx vitest run ${toRun.join(' ')} and fix the failing assertions.`,
    });
  } else {
    notes.push(`J5 refund/offline tests passed: ${r.summary}`);
  }
}

function scanJs(ctx: ProjectContext, emit: Emit, notes: string[], opts: { nativePurchases: boolean; usesRevenueCat: boolean }): void {
  const { code, tests } = jsSources(ctx);
  const sellsSubs = code.some((f) => /_(weekly|monthly|yearly|annual)\b|PURCHASE_TYPE\.SUBS|productType\s*:\s*['"]subs/.test(f.text));
  const iapFiles = code.filter((f) => STORE_CALL.test(f.text));
  if (!iapFiles.length) {
    emit({
      message: 'J0 no code under src/ reads purchases from the store (getPurchases/getCustomerInfo/restorePurchases); entitlement may never be verified',
      fix: 'Read the current entitlement from the store on launch instead of trusting a local flag.',
    });
    return;
  }
  if (opts.nativePurchases) checkNativePurchases(emit, iapFiles, code);
  checkResume(emit, iapFiles, code, opts.usesRevenueCat);
  if (!opts.nativePurchases) {
    notes.push(`J1/J2/J4/J5 apply to @capgo/native-purchases only; this project uses ${opts.usesRevenueCat ? 'RevenueCat (its SDK handles refunds)' : 'another IAP library: check refunds by hand'}`);
    return;
  }
  checkTests(ctx, emit, notes, tests, sellsSubs);
}

export const iapRefundRevocation: Rule = {
  id: 'iap/refund-revocation',
  title: 'A refunded purchase stops granting access',
  category: 'payments',
  severity: 'error',
  references: ['App Store 3.1.1 (In-App Purchase)', 'Google Play Payments policy'],
  rationale:
    'Store purchase lists can include refunded transactions (StoreKit Transaction.all, pending Play purchases). ' +
    'If the app does not filter them, listen for revocations and re-check on resume, a user who got a refund keeps paid features. ' +
    'Unit tests for the refund and offline paths keep that behaviour from regressing.',

  applies(ctx) {
    const swiftSells = swiftFiles(ctx).some((f) => /Product\.products\(|Transaction\.(updates|currentEntitlements)/.test(f.text));
    const sells = depNames(ctx).some((d) => SELLS_DEP.test(d)) || swiftSells;
    return sells || 'no in-app purchase library';
  },

  check(ctx) {
    const findings: Finding[] = [];
    const notes: string[] = [];
    const emit: Emit = (f) => findings.push({ ruleId: this.id, severity: this.severity, ...f });
    const names = depNames(ctx);
    const usesRevenueCat = names.some((d) => /revenuecat|purchases-capacitor/i.test(d));
    const nativePurchases = names.some((d) => /native-purchases/i.test(d));

    if (ctx.exists(APP_DIR)) scanIos(ctx, emit, usesRevenueCat);
    else notes.push(`${APP_DIR} not found: R1-R3 skipped (JS checks still run)`);
    if (names.length) scanJs(ctx, emit, notes, { nativePurchases, usesRevenueCat });
    return { findings, notes };
  },
};
