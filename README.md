# Pécule

Pécule is a personal budgeting application for planning and tracking monthly
income, expenses, savings, and projects. It runs locally in your browser.

## Features

- Track each operation once and mark it as cleared from the monthly ledger.
- Organize entries by account, funding source, and category.
- Import and export JSON backups or export a spreadsheet.
- Optionally synchronize your budget with Google Drive.
- Install Pécule as a web app on supported phones and computers.
- Use your budget offline after the first successful online load.

## Angular preview

The Angular 22 client lives in `frontend/`. Use Node 24.15 or later in the 24.x line.
Run these commands from the repository root.

```bash
npm ci
npm --prefix frontend ci
npm --prefix frontend start
```

Open [http://localhost:4200](http://localhost:4200). Each port has its own browser
storage. The Angular preview still expects v1. Use a separate test account and a v1 backup. Eleventy writes v2.

## Eleventy quick start

Requires Node.js 20+ and npm.

```bash
npm install
npm run dev
```

Open [http://localhost:8081](http://localhost:8081).

## Deployment

Pécule is a static site served by Nginx. Three scripts, run from a clone on the server, manage it:

| Script | Role |
| --- | --- |
| `ops/deploy.sh` | Test, build and publish a release, and set up Nginx and HTTPS |
| `ops/check.sh` | Check the online site, without changing anything |
| `ops/clean.sh` | Remove Pécule from the server, and nothing else |

```bash
# First deployment
bash ops/deploy.sh --ssl --email=you@example.org
bash ops/check.sh

# Update, after a git pull
bash ops/deploy.sh

# Return to the previous release
bash ops/deploy.sh --rollback

# See what cleaning would remove, then remove it
bash ops/clean.sh --dry-run
bash ops/clean.sh
```

Each deployment creates a new release, then switches to it at once: a failed build leaves the site unchanged. To move to
another domain, clean, then deploy again with `--domain=`.

Eleventy remains the default; `--angular` deploys the Angular preview instead.

Read the [deployment instructions](docs/USAGE.md#deployment) for prerequisites and
[domain changes](docs/USAGE.md#remove-or-change-the-domain) before you start.

## Documentation

See the [usage guide](docs/USAGE.md) for setup, data management, and development.
