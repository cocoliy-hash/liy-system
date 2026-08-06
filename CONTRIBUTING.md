# Contributing

Thanks for taking the time to improve Liy System.

## Before opening an issue

- Check existing issues first.
- Use the bug report form for reproducible defects.
- Do not post tokens, `.env` files, database files, private transcripts or server IDs.
- Use the security process in `SECURITY.md` for vulnerabilities.

## Development setup

```bash
npm install
cp .env.example .env
npm run build
npm test
npm run verify:release
npm run smoke
```

`DEMO_MODE=true` can be used for dashboard work without connecting to Discord.

## Pull requests

Keep pull requests focused. Explain the problem, the chosen approach and any migration or permission impact.

Before submitting:

```bash
npm run check
```

When server or dashboard files change, commit the regenerated `dist` output as well. Do not include runtime data, secrets or unrelated formatting changes.

## Code style

- Use two spaces for indentation.
- Keep server-side validation authoritative.
- Reuse the existing auth, capability, CSRF and rate-limit middleware.
- Avoid adding executable custom-command logic such as `eval`, shell calls or arbitrary outbound requests.
- Keep dashboard text direct and specific.
- Prefer small modules over expanding `bot.ts` or `index.ts` without a clear boundary.

## Database changes

Schema changes must be additive or include a safe migration. Increase the schema version, preserve existing data and add a runtime test for the migration path.
