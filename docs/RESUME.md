# Architecture summary

- The Angular 22 client under `frontend/` coexists with the Eleventy release.
  `frontend/src/main.ts` loads Web Awesome and boots the standalone shell.
  Seven lazy routes use the legacy local v1 document and Identity API.
  `core/budget.store.ts` publishes saved snapshots through signals.
  `core/application.ts` adapts shared JavaScript mutations, dialogs and Identity
  events to Angular routing and reactive forms. `domain/` contains typed ledger,
  summary and account projections. Shared validation and migrations remain in
  `src/scripts/core/`. Keep those files when retiring the Eleventy views.
- The default Eleventy/Nunjucks static budgeting app uses native JavaScript,
  Web Awesome, and the Nicolabz design system.
- `index.html`, `_includes/`, and `_data/` define the page and templates.
  `src/scripts/ui/app.js` assembles the UI; `core/` holds budget logic and
  storage, while `services/` integrates the separate Nicolabz Identity API.
  `ui/render-motion.js` animates the difference between two renders.
- Eleventy injects `core/operations.js` into the data and Identity controllers.
  It stores v2 separately under `pecule:budget:v2`. Each entry has one amount,
  one nullable date and an explicit clearing flag. Angular uses the original
  storage API and editor. Keep the two formats separate during the preview. The schema and
  import template are generated from the model during tests and builds; legacy
  backups are migrated and validated.
- Google sign-in and optional automatic Drive synchronization use the Identity
  service. Versioned writes detect conflicts; local data remains available.
- The manifest and versioned service worker enable standalone installation
  and offline use. Eleventy bundles Web Awesome and its icons locally;
  `scripts/build-offline.js` generates an allowlist of public release assets.
  Identity and Drive responses are never cached. The Identity controller
  pauses remote actions offline and verifies the session before resuming sync.
- `npm test` runs Node.js tests; `npm run build` generates the static `dist/`
  site. See [USAGE.md](USAGE.md) for operational details.
