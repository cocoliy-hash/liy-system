# Publishing

## Release 3.9.0

Run the full release gate from a clean working tree:

```bash
npm ci
npm run check
git status --short
```

Commit and push only after all checks pass:

```bash
git add -A
git commit -m "feat: release Liy System 3.9.0"
git push
```

After GitHub Actions is green:

```bash
git tag -a v3.9.0 -m "Liy System 3.9.0"
git push origin v3.9.0
```

Create the GitHub release from the tag, paste the release notes from `docs/DISCORD-CHANGELOG-v3.9.0.md` and attach the release ZIP plus checksum.

Never publish `.env`, `data/`, backups, tokens or real server IDs.
