# Server Setup hotfix 3.10.1

The Server Setup action previously used the dashboard-wide 15-second request timeout while applying many Discord permission overwrites sequentially. A complete 22-resource setup could require roughly 150–200 Discord API operations and continue after the browser had already shown a timeout.

This hotfix:

- applies the complete known permission matrix with one bulk overwrite request per resource;
- preserves unrelated role and member overwrites;
- removes stale direct Server Booster overwrites where no direct access should exist;
- gives Server Setup a dedicated 120-second client timeout;
- keeps the normal 15-second timeout for ordinary dashboard requests.
