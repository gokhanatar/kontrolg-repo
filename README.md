<p align="center">
  <img src="docs/assets/banner.svg" alt="kontrolg — pre-ship checks for mobile apps" width="100%">
</p>

<p align="center">
  <a href="https://github.com/gokhanatar/kontrolg-repo/actions/workflows/ci.yml"><img src="https://github.com/gokhanatar/kontrolg-repo/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="docs/assets/badge-license.svg" alt="License: MIT">
  <img src="docs/assets/badge-node.svg" alt="Node >= 20">
  <img src="docs/assets/badge-deps.svg" alt="Runtime dependencies: 0">
  <img src="docs/assets/badge-network.svg" alt="Network access: none">
</p>

**kontrolg finds the defects that get a mobile build rejected or shipped broken — before a reviewer or a user does.** Every finding points at a file and a line, says what breaks in production, and gives one concrete fix.

It has two halves that work together:

| | What it is | When it shines |
|---|---|---|
| **`kontrolg scan`** | A deterministic, offline, read-only rule engine (TypeScript, zero runtime dependencies). Same input, same answer, every run. | CI, pre-commit, pull requests, GitHub code scanning |
| **`/kontrolg`, `/store-preflight`** | [Claude Code](https://docs.claude.com/en/docs/claude-code) skills that audit a codebase with judgment: security, data layer, performance, store policy. | The questions a pattern cannot answer — "is this RLS policy actually safe?" |

Each rule targets a class of defect that reaches store reviewers and users again and again, and every rule ships with fixtures that prove each detection branch (see [Quality](#quality)).

<p align="center">
  <img src="docs/assets/scan.svg" alt="kontrolg scanning the demo app: hidden unlock flag, geolocation without timeout, Apple product name in the subtitle, remote logo, dialog without a portal" width="100%">
</p>

<sub>Generated from a real run against [`examples/demo-app`](examples/demo-app) by [`scripts/terminal-svg.mjs`](scripts/terminal-svg.mjs) — not drawn by hand.</sub>

---

## Contents

- [Quick start](#quick-start) · [Rules](#rules) · [How it works](#how-it-works) · [Design principles](#design-principles)
- [Configuration](#configuration) · [Output and exit codes](#output-and-exit-codes) · [GitHub Action](#github-action)
- [The Claude Code skills](#the-claude-code-skills) · [Quality](#quality) · [Roadmap](#roadmap) · [Contributing](#contributing)

## Quick start

```bash
git clone https://github.com/gokhanatar/kontrolg-repo.git
cd kontrolg-repo
npm ci && npm run build

node dist/cli.js scan examples/demo-app     # see it fail on purpose
node dist/cli.js scan ../your-app           # then point it at your project
```

```text
kontrolg scan [dir] [--format text|json|sarif] [--output file] [--only ids]
              [--platform ios|android] [--fail-on error|warning|note]
              [--run-tests] [--verbose]
kontrolg rules
```

`--only` takes rule ids or whole areas: `--only iap,review/hidden-features`.

## Rules

14 rules across 8 areas. Each links to a page with what it catches, why it matters, a bad/good example, how to fix it, how to suppress it, and **what it cannot see**.

| Rule | Severity | Catches | Reference |
|---|---|---|---|
| [`review/hidden-features`](docs/rules/review-hidden-features.md) | error | Environment-variable unlocks, review-detection branches, staff-granted premium, obfuscated bundles, remote app URLs, debug menus | App Store 2.5.2, 2.5.19, 3.1.1, 5.6 |
| [`review/ugc-safeguards`](docs/rules/review-ugc-safeguards.md) | error | User content, AI generation or anonymous chat without report, block, filter, contact and terms | App Store 1.2 |
| [`review/permission-denied-path`](docs/rules/review-permission-denied-path.md) | warning | Permission requests that never settle when the user says no (infinite spinners) | App Store 5.1.1, 5.1.5, 2.1 |
| [`review/external-payment-and-ratings`](docs/rules/review-external-payment-and-ratings.md) | warning | Web checkout links for digital goods, rating prompts gated on sentiment | App Store 3.1.1(a), 3.1.3, 5.6.1 · Play In-App Review |
| [`store/trademarks`](docs/rules/store-trademarks.md) | error | 108 third-party marks (with digit tricks and non-Latin spellings), lookalike suffixes, other-platform names, Apple product names in name/subtitle/keywords | App Store 2.3.7, 2.3.10, 4.1, 5.2.1, 5.2.5 · Play metadata policy |
| [`iap/refund-revocation`](docs/rules/iap-refund-revocation.md) | error | Refunded purchases that keep granting access: no revocation listener, unfiltered purchase history, no re-check on resume, no tests proving it | App Store 3.1.1 · Play Payments |
| [`iap/subscription-logic`](docs/rules/iap-subscription-logic.md) | warning | Trial claims without an eligibility check, restore that trusts the first result, offer pages shown to subscribers | App Store 3.1.2 |
| [`security/backend-hardening`](docs/rules/security-backend-hardening.md) | error | Open or test-mode Firestore/Storage rules, uncapped Cloud Functions, missing App Check, no rate limiting, no rules tests | OWASP A01:2021 · API4:2023 |
| [`i18n/permission-strings`](docs/rules/i18n-permission-strings.md) | error | Missing, too-short or wrong-language permission purpose strings for any shipped locale | App Store 4.0, 5.1.1 |
| [`assets/no-remote-assets`](docs/rules/assets-no-remote-assets.md) | error | Images, fonts and media loaded from the network instead of the bundle | App Store 2.1, 4.2 |
| [`layout/safe-area`](docs/rules/layout-safe-area.md) | error | Content under the status bar or home indicator, missing `viewport-fit=cover`, undefined safe-area utilities | Apple HIG · Android 15 edge-to-edge |
| [`layout/sheet-focus`](docs/rules/layout-sheet-focus.md) | error | Dialogs without a portal, focus effects that steal input on every render, dialogs with no way out | WAI-ARIA dialog pattern · App Store 2.1 |
| [`ios/widget-config`](docs/rules/ios-widget-config.md) | error | WidgetKit extensions that do not share an App Group with the app, or never get reloaded | Apple App Groups · WidgetCenter |
| [`release/whats-new`](docs/rules/release-whats-new.md) | warning | Updates without an in-app "What's new" screen, version constants out of sync with the native projects | App Store 2.1 |

Detection is tuned to TypeScript/JavaScript (React, Vite, Capacitor), Swift, Firebase and Android resources — the stacks it was built on. Other stacks are on the [roadmap](ROADMAP.md), each landing with fixtures rather than untested patterns.

## How it works

```text
            ┌──────────────┐     ┌────────────────────┐     ┌──────────────────┐
 project ──▶│ ProjectContext│──▶ │ rules (pure checks) │──▶ │ runner            │──▶ text · JSON · SARIF
 on disk    │ cached reads, │     │ applies() → reason  │     │ config, severity, │    exit code 0/1/2/3
            │ root-confined │     │ check()   → findings│     │ suppressions      │
            └──────────────┘     └────────────────────┘     └──────────────────┘
```

- **[`src/context.ts`](src/context.ts)** — the only way a rule touches the disk: cached reads, vendor directories skipped, symlinks that leave the project root refused, a 2 MB per-file cap. Side effects (running the project's own tests) are injected, and only when the user passes `--run-tests`.
- **[`src/rules/`](src/rules/)** — one file per rule, each a `Rule` object: metadata (id, severity, guideline references, rationale), `applies()` and `check()`. Shared parsers (plist, strings files, IAP sources, trademark normalisation) live in `src/rules/_shared/`.
- **[`src/runner.ts`](src/runner.ts)** — runs the rules, applies `.kontrolg.json`, and turns results into one exit code.
- **[`src/report/`](src/report/)** — text for people, JSON for scripts, SARIF 2.1.0 for GitHub code scanning.

## Design principles

1. **Evidence or it doesn't ship.** A finding without a file and line (or a concrete, named absence) is not a finding.
2. **Skipped is not passed. Crashed is not passed.** A rule that does not apply says why. A rule that throws makes the run fail with exit 1 — an incomplete scan never prints PASS.
3. **Offline and read-only.** A scan makes no network calls and writes nothing into the project. A linter that needs credentials is a linter people stop running.
4. **Suppressions carry a reason.** At least 20 characters, enforced. The reason travels into SARIF, so the justification is visible where the finding would have been.
5. **Patterns are data.** Large detection sets (review rules, trademarks, permission markers) live in typed data modules, separate from the engine, so they can be reviewed and extended without touching the runner.
6. **Every detection branch has a failing fixture.** Each rule ships `bad` and `good` synthetic projects; break the code and a test goes red.
7. **Say what you cannot see.** Every rule page ends with a *Limits* section.

## Configuration

Optional `.kontrolg.json` in the project root:

```json
{
  "rules": {
    "release/whats-new": "off",
    "review/permission-denied-path": "error"
  },
  "suppress": [
    {
      "rule": "assets/no-remote-assets",
      "path": "src/marketing/**",
      "reason": "Marketing pages open in the system browser, not inside the app"
    }
  ],
  "trademarks": { "block": ["Some App You Studied"] }
}
```

A suppression without a real reason is a configuration error, not a warning.

## Output and exit codes

| Exit | Meaning |
|---|---|
| `0` | No findings at or above `--fail-on` |
| `2` | Findings at or above `--fail-on` (default `error`) |
| `1` | A rule crashed, or the input was invalid — the scan is incomplete |
| `3` | No rule applies to this directory |

The last line of text output is always a single `RESULT:` verdict, and scanned content is sanitised so it cannot print a fake one. `NO_COLOR` and `FORCE_COLOR` are honoured.

## GitHub Action

```yaml
# .github/workflows/kontrolg.yml
on: [pull_request]
permissions:
  contents: read
  security-events: write
jobs:
  kontrolg:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: gokhanatar/kontrolg-repo@main
        with:
          fail-on: error
```

Findings appear inline on the pull request through GitHub code scanning, with each rule's rationale and help page attached.

## The Claude Code skills

The engine answers "is this pattern present?". The skills answer the questions a pattern cannot.

**`/kontrolg`** runs an autonomous audit pass: it detects the stack, scans 13 categories (secrets and trust boundaries, RLS *policy logic* rather than presence, race conditions, money and time arithmetic, performance with a measured baseline, observability, store compliance), writes a prioritised `KONTROLG-REPORT.md` with file-and-line evidence and a mandatory **"do not do this now"** section, then fixes what you approve — one commit per fix, build and tests after each. It stops and asks before deploying, migrating schemas, adding dependencies, touching auth, or deleting anything.

**`/store-preflight`** answers one question — *would a reviewer reject this build, and why?* — separating hard blockers (account deletion, privacy manifest, permission strings, Sign in with Apple, UGC safeguards) from reviewer-dependent risk such as minimum functionality for wrapper apps.

```bash
./install.sh          # copies skills/ and commands/ into ~/.claude/
```

Then type `/kontrolg` or `/store-preflight` in any project, or just ask *"is this production ready?"*.

Two rules shaped the skills more than any other:

- **Absence is harder to prove than presence.** An early version reported "no error tracking" from an empty grep for `Sentry`; the project had a hand-rolled reporter. The skill must now search a second, broader way and open the file before claiming something is missing — and withdrawing a false finding counts as a success.
- **Comment–code mismatch is the highest-yield check.** When a comment says a safeguard exists, verify the code. `// limit added` survives the refactor that deleted the limit.

## Quality

Measured on this commit, not estimated:

| | |
|---|---|
| Rules | 14, each with `bad` and `good` fixtures and a docs page |
| Tests | 95 passing (Vitest), 14 fixture sets, 192 fixture files |
| Coverage | 94% statements · 88% branches · 99% functions |
| Speed | ~0.1 s for the demo app on a laptop |
| Supply chain | 0 runtime dependencies; dev-only TypeScript, Vitest, `@types/node` |

Every commit carries a `Verified:` line naming what was actually run. A leak gate ([`scripts/leak-check.mjs`](scripts/leak-check.mjs)) runs in CI and before every push.

## Roadmap

Benchmark suite with precision/recall per rule, baseline mode for adopting the tool on an existing codebase, Android manifest rules, iOS privacy-manifest coverage, React Native and Flutter. Details in [ROADMAP.md](ROADMAP.md).

## Contributing

New rules, detection for other stacks and false-positive reports are the most valuable contributions. [CONTRIBUTING.md](CONTRIBUTING.md) walks through adding a rule end to end.

## License

MIT — see [LICENSE](LICENSE). Not affiliated with Apple, Google or Anthropic. App Store, Google Play and Claude Code are trademarks of their respective owners.
