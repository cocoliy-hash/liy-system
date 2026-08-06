# Publishing the repository

Before pushing a release:

```bash
npm ci
npm run check
git status
```

A public repository must not contain:

- `.env` files other than `.env.example`
- Discord or ngrok credentials
- real guild, role, channel, message or user IDs
- `data/`, SQLite files or backups
- ticket transcripts or audit exports
- host panel configuration containing access tokens

## Publish 3.8.0

From an existing clone:

```bash
git checkout main
git pull --ff-only
git add -A
git commit -m "feat: release Liy System 3.8.0"
git push

git tag -a v3.8.0 -m "Liy System 3.8.0"
git push origin v3.8.0
```

After pushing:

1. Confirm the latest CI workflow is green.
2. Protect `main` and require the CI check before merging.
3. Create the `v3.8.0` GitHub release from the tag.
4. Paste the release section from `CHANGELOG.md` into the GitHub release notes.
5. Attach the deployment ZIP if users need a direct Pterodactyl upload.
6. Do not merge dependency updates until their CI run passes independently.
