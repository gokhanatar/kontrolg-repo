# Roadmap

kontrolg has two halves that grow together: **skills** (`/kontrolg`, `/store-preflight`) that read a codebase with judgment, and a **deterministic engine** (`kontrolg scan`) whose rules give the same answer every run. The long-term goal is for every finding the skills keep rediscovering by hand to become a rule with a fixture that proves it, and for the skills to spend their judgment only where a rule cannot reach.

Items are ordered by value, not by size. Each one names how it will be verified, because a rule without a failing fixture is a claim, not a check.

## Next

- **Benchmark suite.** A set of small synthetic apps with seeded, documented defects (`bench/<case>/EXPECTED.json`). `npm run bench` reports precision and recall per rule and per release, so a regression in detection shows up as a number in CI, not as a missed rejection.
  *Verified by:* bench runs in CI; README table generated from its output, never typed by hand.
- **Baseline mode.** `kontrolg scan --baseline .kontrolg-baseline.json` reports only findings that are new since the baseline, keyed by a stable fingerprint (rule + file + normalised evidence). Lets an existing project adopt the tool without fixing everything on day one.
  *Verified by:* fingerprint stability tests across line shifts and whitespace changes.
- **PR annotations without code scanning.** A `--format github` reporter that prints `::error file=…,line=…::` workflow commands, for repositories where SARIF upload is not available.
- **Rule docs site.** Generate a static page per rule from `docs/rules/*.md` and the rule metadata, linked from SARIF `helpUri`.

## Rules

- **Android: permission and manifest checks.** Declared-but-unused permissions injected by plugins; `foregroundServiceType` missing for Android 14+ foreground services; exported components without permissions.
- **Privacy manifest coverage (iOS).** Cross-check `PrivacyInfo.xcprivacy` required-reason API declarations against the APIs the code and bundled SDKs actually call.
- **Account deletion reachability.** For apps with sign-in: a deletion path that is reachable from settings, deletes server-side data, and is not just a mail link.
- **Hard-coded prices.** Currency literals rendered on a paywall instead of the store's localized price string.
- **Restore purchases and auto-renew disclosure** present on every paywall variant.

## Stacks

The detection patterns are tuned to TypeScript/JavaScript (React, Vite, Capacitor), Swift, Firebase and Supabase. Each new stack lands with fixtures, not just patterns:

- React Native (Expo and bare)
- Flutter (Dart sources, `pubspec.yaml`, platform folders)
- Native Android (Kotlin, Gradle)

## Engine

- Parallel rule execution with a shared, size-bounded file cache.
- `--changed-since <ref>` to scan only files touched in a branch.
- Machine-readable rule catalogue (`kontrolg rules --format json`) for editor integrations.

## Not planned

- **Network calls during a scan.** Store-side state (what is uploaded, what is approved) belongs to release tooling with API credentials. A linter that needs a key to run is a linter people stop running.
- **Auto-fixing code.** Rules point at the line and say what to change. Edits stay with the developer (or the `/kontrolg` skill, which asks first).
