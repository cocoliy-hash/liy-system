# Update an existing GitHub clone to 3.9.0

Use the supplied `update-liy-v3.9-from-zip.sh` from a clean clone. The script preserves `.git`, `.env`, `data/`, `backups/` and `node_modules/`, installs dependencies and runs the complete project check before committing.

```bash
cd /path/to/liy-system
bash /path/to/update-liy-v3.9-from-zip.sh /path/to/Liy-System-v3.9.0-Server-Access-Setup.zip
```

The script stops before commit/push if any check fails.

After the newest GitHub Actions run is green:

```bash
git tag -a v3.9.0 -m "Liy System 3.9.0"
git push origin v3.9.0
```

Create a GitHub release from `v3.9.0` and attach the release ZIP and SHA-256 file.
