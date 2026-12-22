# Pécule — Angular migration plan

**Status** · Angular preview implemented · release validation pending
**Branch** · `feat/angular-migration` from `develop`  
**Scope** · Replace the Eleventy frontend while preserving the existing budget, user experience, static hosting and optional Nicolabz Identity integration.

## How to use this plan

Read [AGENTS.md](../AGENTS.md), [PROJECT.md](PROJECT.md), [RESUME.md](RESUME.md) and [USAGE.md](USAGE.md) before starting. The release gates below distinguish the original target from the verified implementation.

Work through the requested phases in order. Keep each phase reviewable. Check a phase only after its acceptance checks pass. Record the commit, checks run, results and any unverified scenarios under that phase. Keep Eleventy deployable through P11. Merge and production rollout are separate operations.

## Implementation record · 2026-12-16

Code revision `56b19f9`. See [the usage guide](USAGE.md#angular-preview) for reproducible checks.
The checkboxes track the original tasks. Open boxes include partial work and release checks.

| Phases | Result and outstanding work |
| --- | --- |
| P0 | Independent Angular workspace and lockfile. Both production builds passed. Captured seven views at 390 and 1440 pixels per client. |
| P1–P2 | Typed projections, reactive budget snapshots and period state. Both clients deliberately share JavaScript validation, migration, editing and financial primitives. The full TypeScript port remains open. Test fixtures cover actual zero, transfers, savings, cents, older versions, invalid JSON and storage failure. |
| P3–P7 | Seven lazy pages, responsive header, editor and chart implemented. Checked navigation, month rollover, recording, subgroups, accounts, projects and categories in Chromium. Some icons differ. Full keyboard and cross-browser parity still require review. |
| P8 | Tested import failure and recovery, JSON round trip and workbook totals offline. Reset continues to use the previous implementation. |
| P9 | Reused the version-aware Identity client and its session state. Simulated conflict cancellation without writes. Real Google login, consent, expiry and Drive write checks remain open. |
| P10 | Kept the same worker URL and cache scope for upgrades. Tested offline reloads, unvisited routes and exports. The existing suite checks partial install failure. |
| P11 | Local same-origin Eleventy → Angular → Eleventy rehearsal retained an added expense and a synthetic Drive anchor. Both builds, 38 Node tests, 4 Vitest tests, 10 Chromium journeys and Bash syntax checks passed. HTTPS staging and live Nginx tests remain open. |
| P12 | Deferred until a validated cutover. Retain Eleventy as the default deployment and rollback target. |

The initial budget screen issued 49 requests in Eleventy and 27 in Angular in
the capture harness with worker registration blocked and Identity intercepted.
This excludes offline preparation. The complete build directories measured
about 1.78 MB and 2.03 MB respectively. Angular reported 387 kB of initial
bundles before compression, excluding separately copied assets.

## Target architecture

Build a standalone Angular 22 client in `frontend/` with strict TypeScript, SCSS, typed reactive forms and lazy routes. Preserve static delivery. Keep Google sign-in optional. No new backend, data format, UI redesign or storage engine is required.

| Location under `frontend/src/app/` | Responsibility |
| --- | --- |
| `app.ts`, `app.html`, `app.config.ts`, `app.routes.ts`, `app.menu.ts` | Bootstrap, providers, route definitions and menu metadata |
| `core/auth`, `core/sync`, `core/storage`, `core/pwa` | Identity, versioned synchronization, browser persistence and offline lifecycle |
| `core/state` | Shared budget, period, session and synchronization state |
| `domain/` | Framework-independent models, calculations, validation and migrations for budgets, periods, accounts, transactions and projects |
| `features/` | Dashboard, budget, transactions, analytics, projects, accounts and settings |
| `layout/` | Application shell, header, mobile navigation, profile menu and footer |
| `shared/` | Reusable controls, pipes, directives and validators with no dependency on a feature |

Use one page per feature, e.g. `features/budget/budget-page.component.{ts,html,scss}` with a colocated spec. Add `components/`, `dialogs/`, `models/` and `services/` only as needed. Keep form drafts and transient filters local. Share domain types across features. Add a facade only when orchestration becomes difficult to follow in the page.

Use private writable signals and expose read-only state. Derive totals with computed signals. Use RxJS for asynchronous work where ordering, retries or cancellation matter. Keep network and storage calls out of domain calculations.

**Read path.** Load and validate local data before contacting Identity. An unreadable budget must remain recoverable. Opening a missing month must never create it.

**Write path.** Validate the proposed change, apply domain rules, persist the next snapshot, publish the saved state and schedule synchronization if eligible. On a failed write, preserve the last valid snapshot, keep the draft available and surface the error. Never upload an unsaved change.

## Delivery sequence

### P0 — Establish a baseline and scaffold Angular

- [x] Run `npm ci` and `npm run check` at the repository root. Record existing failures, generated files, build size and initial network requests.
- [ ] Capture desktop and mobile references for all seven views. Create synthetic fixtures for empty, legacy, populated and invalid budgets. Record current totals, exported files and storage keys.
- [x] Verify Angular 22 toolchain compatibility, pin the selected versions and create an independent workspace and lockfile under `frontend/`. Set up Vitest and a Playwright smoke test. Use isolated development origins and synthetic data.
- **Pass when** both applications build independently, Angular renders its shell and the existing deployment still serves Eleventy.

### P1 — Port the budget rules

- [ ] Map `src/scripts/core/` to pure TypeScript. Separate browser I/O from validation, legacy migration and calculations. Preserve the v1 schema and template generated by `scripts/build-budget-schema.js`.
- [ ] Run the same fixtures through both implementations. Compare serialized budgets, monthly totals, annual summaries and validation outcomes.
- **Pass when** amounts match to the cent, zero differs from an absent actual amount, internal transfers are excluded from external income and savings are counted once. Test December to January and missing months.

### P2 — Restore local state

- [x] Implement the storage adapter and budget and period stores. Preserve existing keys, synchronization anchors and unrelated origin data. Never call `localStorage.clear()`.
- [ ] Test valid and legacy data, malformed JSON, unsupported versions, denied storage and quota failures. Verify that startup cannot overwrite an unreadable budget with an empty one.
- **Pass when** a legacy session opens, edits survive reload and the previous frontend can reopen the saved v1 document on the same origin.

### P3 — Rebuild the shell and navigation

- [ ] Integrate the Nicolabz design system through its existing sync process. Keep copied assets untouched. Inventory Web Awesome controls and icons before replacing any dependency.
- [ ] Rebuild the responsive shell, theme toggle, bottom navigation, user menu, dialogs, confirmations and notifications. Keep settings in the user menu and export in settings.
- [x] Register lazy routes. Preserve the current default view. Validate URL periods and define a predictable fallback for invalid routes.
- **Pass when** desktop and mobile navigation, browser history, focus restoration, keyboard access and dialog stacking match the baseline.

### P4 — Dashboard and periods

- [x] Implement `/dashboard` and the shared period selector. Keep route parameters and selected period consistent across views.
- **Pass when** browsing an absent month leaves storage unchanged and each summary switches from planned to actual only when all relevant entries have actual values.

### P5 — Monthly budget

- [x] Implement `/budget/:period` using `YYYY-MM`. Port income and expense tables, funding filters, subtotals, editing, recording and month preparation.
- **Pass when** preparation copies plans without actuals, copying into an existing month requires confirmation, cancellation preserves data and independent subtotal groups retain their state during navigation.

### P6 — Transactions, accounts and projects

- [x] Port `/transactions`, `/accounts` and `/projects`. Reuse the same domain rules and store for linked entries and balances.
- **Pass when** edits propagate across views after reload, existing deletion safeguards hold and account balances match the reference fixtures.

### P7 — Annual analytics

- [x] Implement `/analytics/:year` using prepared months only. Share aggregation rules with the dashboard.
- **Pass when** empty, partial and complete years match Eleventy, including linked transfers and savings. Switching years must never prepare a month.

### P8 — Settings and portability

- [x] Port `/settings`, preferences, JSON import and export, Excel export and reset. Keep schema generation automated. Load ExcelJS on demand and include its assets in offline preparation.
- **Pass when** JSON round trips work in both directions, invalid imports leave data unchanged, workbook values match the baseline and reset affects only the intended Pécule keys.

### P9 — Identity and Drive

- [ ] Port `src/scripts/services/` and the Identity controller. Keep credentials and tokens on the Identity server. Preserve session checks, versioned writes and conflict handling.
- [ ] Test local-only, remote-only, simultaneous and unchanged revisions. Simulate session expiry, unreachable Identity, a stale write and an edit during upload.
- **Pass when** reconnect verifies the session before comparison, cancellation preserves both copies and a late response cannot mark a newer edit as synchronized. Verify with a dedicated test account before rollout.

### P10 — Offline installation and upgrades

- [ ] Compare the current `src/pwa/sw.js` and `scripts/build-offline.js` with Angular's worker against the same tests. Select one worker per scope. Preserve the installed app identity, scope and update path.
- [x] Precache public assets required by all routes and exports, including lazy chunks. Exclude budget documents, Identity and Drive traffic. Show offline readiness only after successful preparation.
- **Pass when** an existing installation upgrades on the same origin, an interrupted update leaves the last working release usable and every route opens offline even if never visited. Edit, reload, export and reconnect.

### P11 — Release rehearsal and rollback

- [ ] Run both builds and test suites, then Playwright journeys on desktop and mobile. Compare screenshots, bundle sizes and network requests with P0. Record measured differences.
- [ ] Rehearse on staging using `ops/`. Serve the Angular browser output with an SPA fallback for navigation only. Missing assets must return 404. Verify deep links, HTTPS, manifest, worker updates and Identity configuration.
- [ ] Archive the previous static release and worker. On the same staging origin, upgrade from Eleventy, edit a synthetic budget, restore the previous release and verify worker replacement, reload, data readability and Drive anchors. Never clear browser data as a rollback step.
- **Pass when** the upgrade and rollback both work without data loss, all financial comparisons pass and unresolved regressions are documented and addressed before cutover.

### P12 — Retire Eleventy

- [ ] After a validated cutover, remove obsolete templates, entry points and build dependencies. Retain regression fixtures, schema generation, relevant tests and the rollback artifact.
- [ ] Update deployment scripts in `ops/`, CI, README, USAGE and RESUME with verified commands and actual architecture. Flag any required changes to protected documentation for separate approval.
- **Pass when** a clean checkout can build, test and deploy the Angular application without Eleventy, and the complete P11 suite still passes.
