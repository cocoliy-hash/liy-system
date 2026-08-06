# Update an existing GitHub clone to 3.8.0

Back up the production `.env` and `data/` directory before changing deployed files. They are not part of this repository update.

## Option A: apply the patch

Copy `Liy-System-v3.8.0-Obsidian-Aurora.patch` into the repository root, then run:

```bash
git checkout main
git pull --ff-only
git status --short
git apply --check Liy-System-v3.8.0-Obsidian-Aurora.patch
git apply Liy-System-v3.8.0-Obsidian-Aurora.patch
npm ci
npm run check
git add -A
git commit -m "feat: release Liy System 3.8.0"
git push
```

`git status --short` should be empty before applying the patch.

## Option B: replace from the release ZIP

Unpack the release into a separate folder. Copy its contents over the existing clone while preserving:

- `.git/`
- `.env`
- `data/`
- any host-specific files that are intentionally not tracked

Then run:

```bash
npm ci
npm run check
git add -A
git commit -m "feat: release Liy System 3.8.0"
git push
```

## Release tag

After the latest GitHub Actions run is green:

```bash
git tag -a v3.8.0 -m "Liy System 3.8.0"
git push origin v3.8.0
```
