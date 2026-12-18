# demo-app

A small, fictional expense tracker with seeded defects. It exists so you can see what
`kontrolg scan` reports without pointing it at your own project:

```bash
npm ci && npm run build        # from the repository root
node dist/cli.js scan examples/demo-app
```

Every defect here is deliberate and synthetic. Each one maps to a rule in `docs/rules/`.
