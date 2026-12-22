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

The static site can be deployed with `ops/deploy.sh`. Eleventy remains the default. The Angular preview requires `--angular` and SPA routes. See the
[deployment instructions](docs/USAGE.md#deployment) before running it.

## Documentation

See the [usage guide](docs/USAGE.md) for setup, data management, and development.
