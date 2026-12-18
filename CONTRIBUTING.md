# Contributing

## Most wanted

1. **Rules for stacks that are not covered yet** — React Native, Flutter, native Android (Kotlin), Supabase edge functions. A rule for a new stack lands with fixtures from that stack, not with patterns nobody has run.
2. **False-positive reports.** A rule that fires on correct code is a bug. Open an issue with a minimal snippet and the rule id. A narrower rule helps everyone; a tool that cries wolf gets switched off.
3. **Defects the tools walked past.** If a scan or a `/kontrolg` pass missed something real, describe the shape of it. That is usually the next rule.

## Development

```bash
npm ci
npm run typecheck      # tsc --noEmit over src/ and test/
npm test               # vitest
npm run build          # emits dist/
node dist/cli.js scan examples/demo-app
```

Requires Node 20 or newer. There are no runtime dependencies, and a new one needs a strong reason.

## Adding a rule

A rule is one file in `src/rules/` exporting a `Rule` (see [`src/types.ts`](src/types.ts)). Use [`src/rules/no-remote-assets.ts`](src/rules/no-remote-assets.ts) as the smallest complete example.

1. **Metadata.** `id` is `area/kebab-name` (areas: `review`, `store`, `iap`, `security`, `i18n`, `assets`, `layout`, `ios`, `release` — add one only when none fits). Give a default `severity`, public guideline `references`, and a `rationale` that says what breaks in production, in one paragraph.
2. **`applies(ctx)`** returns `true`, or a short reason string. A rule that does not apply is reported as *skipped with that reason* — never as passed.
3. **`check(ctx)`** reads only through the context (`ctx.files`, `ctx.read`, `ctx.readJson`, `ctx.hasDep`) and returns findings. Each finding has a `file` and `line` when a location exists, `evidence` from `lineAt()`, and a `fix` that is one concrete step. Use `notes` for what the rule could not check.
4. **No side effects.** No network, no writes, no child processes. If a check truly needs to run something (the project's own tests), it goes through an injected hook on the context, opt-in from the CLI.
5. **Register** the rule in [`src/rules/index.ts`](src/rules/index.ts), in the group that matches its stakes.
6. **Fixtures** in `test/fixtures/<rule-file>/`: a `good` project that must produce zero findings and at least one `bad` project per detection branch. Write them by hand and keep them minimal; never copy code from a real app. Test files inside fixtures are named `*.spec.ts` so Vitest does not collect them.
7. **Tests** in `test/rules/<rule-file>.test.ts`: bad → the exact findings expected, good → none, plus the skipped-reason case. Break the detection on purpose once and watch the test go red.
8. **Docs** in `docs/rules/<area>-<name>.md`: what it catches, why it matters, a short bad/good example, how to fix, how to suppress, and **limits** — what the rule cannot see.
9. Add the rule to the table in the README.

## Before you open a pull request

```bash
npm run typecheck && npm test && npm run build && npm run leak-check
```

- One logical change per commit, conventional prefix (`feat(rules):`, `fix:`, `docs:`, `test:`).
- End the message with a `Verified:` line naming what you actually ran, e.g. `Verified: tsc; vitest 101/101`. If nothing ran, write `Verified: none (<reason>)`.
- Do not weaken a failing check to make it pass. If a check is wrong, say why in the PR and change it on purpose, with a test that shows the new behaviour.

## Skills (`skills/`)

The skill files are prompts, not programs, so they are validated by use:

1. `./install.sh`
2. Run `/kontrolg` or `/store-preflight` on a project you know well.
3. Check that a new instruction fired, and fired *correctly*. Note false positives in the PR.

Every check in `audit-rules.md` has the same shape: a search that produces suspicion, a confirming step (a second search, or "open this file"), the judgment in plain sentences, and a false-positive warning where the pattern is known to over-fire. A check without a confirming step will not be merged. English only, imperative mood, no emoji; keep `SKILL.md` lean and put detail in `references/`, which load on demand.

## License

By contributing you agree that your work is released under the MIT License.
