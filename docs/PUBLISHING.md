# Publishing the repository

Before the first push:

```bash
npm run check
git init
git add .
git status
git commit -m "chore: publish Liy System 3.7.0"
git branch -M main
git remote add origin https://github.com/<account>/liy-system.git
git push -u origin main
```

Review `git status` before committing. A public repository must not contain:

- `.env` files other than `.env.example`
- Discord or ngrok credentials
- real guild, role, channel, message or user IDs
- `data/`, SQLite files or backups
- ticket transcripts or audit exports
- host panel configuration containing access tokens

After pushing:

1. Add a short repository description.
2. Select the `discord-bot`, `typescript`, `sqlite`, `express` and `self-hosted` topics.
3. Enable Issues and private vulnerability reporting.
4. Protect the `main` branch and require the CI check before merging.
5. Create a `v3.7.0` release from the first public commit.
6. Attach the deployment ZIP generated during release preparation when users need a direct Pterodactyl upload.

Replace `<account>` with your GitHub username or organization before running the remote command.
