# Usage guide

## Angular preview

Use Node 24.15 or newer in the 24.x line. Both lockfiles are required. The root
workspace supplies the schema generator, Web Awesome and ExcelJS. From the root,
run `npm ci`, `npm --prefix frontend ci`, then `npm --prefix frontend start`.
Open [http://localhost:4200](http://localhost:4200). Development runs without
the offline worker. Use a separate test account and register that exact origin
with Identity for Google sign-in. A different port means a different local budget.

Run the following checks from the root after installation. The first command
builds the Eleventy release required for the upgrade and rollback test.

```bash
npm run check
npm --prefix frontend test
npm --prefix frontend run build
npm --prefix frontend run e2e
```

The browser suite uses Playwright Chromium. Set `CHROMIUM_PATH` to an installed
Chromium executable if using a system browser. The suite starts a local preview,
uses synthetic data and intercepts Identity requests. To compare both UIs,
run `node scripts/reference.mjs` from `frontend/` after both builds. Captures
are written to the ignored `frontend/test-results/` directory.

For manual offline tests run `node scripts/preview.mjs` from `frontend/` after
the production build and open [http://127.0.0.1:4180](http://127.0.0.1:4180).
Wait for offline readiness before disconnecting. When switching releases, use
**Recharger** in the update banner so the new service worker can activate.

### Angular hosting

The Angular output is `frontend/dist/browser/`. Use the complete directory,
including `sw.js`, at the origin root. The optional `--angular` flag in
`ops/deploy.sh` selects this build and always creates a separate release.
The default deployment remains Eleventy. Test in staging before production.

For a new Nginx configuration the Angular option adds route handling when
generating the server block. The deployment script preserves existing TLS
configuration. On an existing server, check that the following location is
present alongside the static file locations before switching releases.

```nginx
location ~ ^/(dashboard|transactions|accounts|projects|settings|budget(/[0-9]+-[0-9]+)?|analytics(/[0-9]+)?)/?$ {
    try_files $uri /index.html;
}
```

Verify direct navigation to a month, a missing asset returning 404 and the
Identity callback on HTTPS. Keep the previous release, including its worker,
for rollback. Restoring it requires switching the current release back and
allowing the worker to update online. Keep browser storage intact.

## Eleventy requirements and development

Install Node.js 20 or newer and npm, then run:

```bash
npm install
npm run dev
```

Open `http://localhost:8081`. The application works locally without Google.

```bash
npm test
npm run build
```

Tests cover budget imports, data editing, offline caching and synchronization,
using Node.js's test runner. The build generates the static site in `dist/`.
Both commands regenerate the public JSON schema and import template in
`src/assets/schemas/` from the budget model.

Notifications and confirmation prompts float at the top left of the screen.
Success messages are green, errors are red, and confirmations are amber.
Browsers supporting the Popover API also display them above open dialogs.

## Install Pécule as a web app

Open the deployed Pécule URL over HTTPS in a supported browser. In Chrome on
Android, open the browser menu and select **Install app** or **Add to Home
screen**. On iOS, use Safari's share menu and **Add to Home Screen**. On
supported desktop browsers, use the install option in the address bar or menu.
The exact wording depends on the platform and browser.

Pécule opens in a standalone window with its own icon. Installation does
not require an app store. The existing browser storage and optional Google
Drive synchronization mechanisms are unchanged; storage sharing between the
installed app and browser tabs depends on the platform and browser profile.
Keep a JSON backup or use Drive when switching between app instances.

The manifest is served at `manifest.json`, using the existing static JSON
content type. It references PNG icons in `assets/brand/` derived from
`pecule.svg`, including a padded maskable icon for Android launchers.
Eleventy copies these files during the build. Local development on
`http://localhost:8081` also provides a secure context for installation tests.

The header shows `pecule-idle.png`, an animated version of the squirrel drawn
at one pixel per cell. Its poses and timings live in `scripts/build-squirrel.js`
(Node.js 20.15 or newer). After editing them, run `npm run build:squirrel` and
commit the image. Visitors who ask for reduced motion get the still `pecule.svg`.

`src/scripts/ui/render-motion.js` animates page changes, tabs, progress bars, the
yearly chart and the expense ring. Every render replaces the page markup, so the
module reads the displayed state first and animates only what changed. Durations
and distances are set in that file. Reduced motion shows the final state at once.

## Offline use

Open the production build online at least once. Wait for **Disponible hors
connexion** in the footer before disconnecting. A service worker prepares a
versioned cache of public HTML, JavaScript, styles, icons, and export assets.
You can then reload Pécule, navigate, edit your budget, and export backups
without an internet connection. If preparation fails, reconnect and reload.
Clearing site data, private browsing, and browser storage eviction may remove
the cache or local budget; keep regular external JSON backups.

While offline, a banner confirms that edits are saved in this browser.
Google authentication and remote actions are unavailable. Once the browser
reports connectivity again, Pécule verifies the current session, then compares
the local budget and the latest Drive version. Offline edits are uploaded when
only the local budget changed. If both copies changed, choose which one to
keep; cancellation preserves both. If the Google session has expired, sign in
or reauthorize Drive. A network connection does not guarantee that the
Identity server is reachable: use the existing retry action if necessary.

Synchronization runs while the application is open, including after an
offline reload. No background sync is promised while it is closed. Budget
data, authentication responses and Drive documents are never stored in the
service worker cache. The existing per-browser localStorage budget and
synchronization anchors are unchanged. Avoid simultaneous editing in several
tabs of the same browser.

### Offline development and updates

`npm run dev` does not register a service worker, so development changes
are not masked by the offline cache. To test offline behavior locally with
Python 3, run:

```bash
npm run build
python -m http.server 8082 --bind 127.0.0.1 --directory dist
```

Open `http://localhost:8082`, wait for the offline-ready status, then use
the browser's DevTools network offline option, reload, and edit a budget.
For Drive testing, register that exact origin with the Identity service.
Use a separate port from the development server.

Eleventy bundles only the Web Awesome components used by Pécule, plus the
existing Font Awesome icons, from pinned npm dependencies. When adding a
new Web Awesome component or icon, update `scripts/webawesome-entry.js`
or `scripts/build-webawesome.js` respectively. The application remains
native JavaScript; only the UI vendor assets are bundled with esbuild.

The build generates `dist/sw.js` from `src/pwa/sw.js` with a hash of the
actual public release files. An update installs completely before it can
activate. Pécule checks for one on load and when the app returns to the
foreground, then shows **Nouvelle version disponible**. **Recharger** activates
it and reloads that tab; other open tabs show the same banner and reload only
when asked. A plain browser reload keeps the previous release. Tabs opened
before this banner existed must all be closed once to update. Older Pécule caches for the same scope are removed
only after successful activation. The worker does not intercept unrelated
URLs or cache remote requests.

## Budgeting

The Eleventy dashboard shows income, expenses, savings and the amount left
after all operations. Each entry has one amount, an optional date within the
month and an independent clearing flag. Use the circle to confirm a movement
against a statement. Use **Annuler** to undo it or tap the circle again.
Clearing changes confirmed totals while keeping the monthly budget stable.
Monthly totals reflect movements and exclude opening account balances.

**Budget** starts with the balance of each account to date, what is still to
come and the end of the month. The balance to date counts cleared movements
and **Déjà dépensé**, even before clearing: spendings on an expense leave its
account, spendings on a transfer leave the account that received it. Internal transfers leave the source
account and reach the destination one. Tap an account to show it and filter
the operations. Its opening balance is entered once, as it was before any
operation of the chosen month, and is then carried from month to month.
Without it, the amounts only reflect the movements of the displayed month.

Under the amount of a fixed or variable expense, or of an internal transfer,
**Déjà dépensé** lists what has been spent so far. The ledger then shows what
is left, with the planned amount below it, and flags an exceeded amount in red.
Totals count the planned amount of an expense, or what was spent once it is
exceeded. Internal transfers are not expenses, so their overrun leaves these
totals unchanged and only reduces the balance of the account that received them.
Duplicates and monthly copies start without these spendings.

Select the label to edit, duplicate or delete an operation. Use **+** for
income, expenses and savings. A funding source determines the expense account.
Internal transfers are excluded from external income. The journal supports
search, account, funding, category and status filters.

Browsing an empty month does not create data. Prepare it from the previous
month or start empty. **Budget** can also copy the current month forward.
An existing month is protected. Copies start uncleared and retain their
funding links. Dates are capped at the last day of the destination month.

For savings, choose a project to add cleared contributions to the initial
amount through the selected month. Do not include linked contributions in
the initial amount. Clearing and reversing a credit installment updates the
repayment total. Fully repaid credits are excluded from monthly copies.

The app shell, theme, icons, components and tables use Nicolabz Design System
`518f710`. Refresh the local copy from an adjacent checkout with
`npm run sync:design-system`, then run `npm run check` and review the diff.

On screens up to 590 px wide, the bottom bar shows four views and **Plus**.
Open **Plus** for projects, accounts and settings.

## Animated background

The Eleventy pages show a scene behind their content: the season, or an event for
a few days. Open **Paramètres → Apparence → Fond animé** and choose **Désactivé**,
**Saisons** or **Saisons et fêtes** (default). The choice is stored in this browser
and is not part of backups or Drive synchronization. **Voir l’aperçu** shows any
scene until you open another page. The Angular preview does not have it.

Scenes are drawn at 30 images per second at most and stop while the tab is hidden.
With reduced motion set on the device, the scene is a still image.

The scenes and dates come from Cortex, through Batch & Co. Lunar New Year, Eid, Holi
and Diwali use a table that ends in 2031. Add the next years to `MOVABLE_EVENTS` in
`src/scripts/ui/background/calendar.js`. A test fails when no future year is left.

## Backups, import, and reset

Use **Paramètres → Données et sauvegardes** to export or import a JSON budget
and download the template or validation schema. JSON is the complete,
reimportable backup. Eleventy uses Pécule v2 with monthly `YYYY-MM`
periods. The template and schema are `pecule-modele-import-v2.json` and
`pecule-budget-v2.schema.json`. Imports accept `.json` files up to 5 MiB and
validate the schema and business relationships before asking to replace local
data.

On first load, Eleventy reads a legacy document when v2 is absent and keeps
the original browser key. An actual amount, including zero, takes precedence
and marks the entry as cleared. Otherwise the planned amount is used. The
actual date takes precedence when present. Export the original before testing
across devices. V1 and v2 do not mirror subsequent edits. Angular cannot open
v2. Test Angular with a different Drive account. Confirming a v2 upload can
make the remote budget unreadable to older clients.

Historical v1–v4 backups are converted to the current format. Older local data
is preserved during migration, and a recovery copy is made before a successful
import when the existing budget can be read. An invalid local backup is not
silently replaced with example data.

**Paramètres → Données et sauvegardes → Exporter en Excel** exports an Excel workbook with one sheet per year. It is
for consultation, not a complete backup: Excel import is not implemented.

**Réinitialiser toutes mes données** requires entering `EFFACER`. By default
it resets this browser and removes old local recovery copies. If Drive is
connected, the empty budget is then synchronized automatically; a conflict
requires choosing which version to keep. The optional immediate Drive reset
replaces the remote document first using a version-checked write; a failed
write or conflict leaves the local budget intact. Neither option deletes the
Drive file or revokes Google access. Export a backup before resetting.

## Google sign-in and Drive

Pécule uses a separate Nicolabz Identity server. Configure its public API URL
in `src/scripts/config/identity.js` if necessary: localhost uses
`http://localhost:3000`, while other hosts use `https://auth.nicolabz.dev`.
The app ID is `pecule`. Google credentials and encryption keys remain on the
server, never in the browser app.

For local development, configure the Identity server's `PUBLIC_BASE_URL` and
allow the exact Pécule origin in `CLIENT_APPS_JSON`, preserving other registered
applications:

```dotenv
PUBLIC_BASE_URL=http://localhost:3000
CLIENT_APPS_JSON=[{"id":"pecule","origins":["http://localhost:8081"],"requiresDrive":true}]
```

Configure Google OAuth callbacks on the Identity server's origin, and restart
the server after configuration changes. Use `localhost` consistently rather
than mixing it with `127.0.0.1`. In production, use HTTPS and register the exact
deployed Pécule origin.

With `requiresDrive` enabled for Pécule on the Identity server, Drive consent
is requested during **Connexion Google**. Existing sessions without Drive can
use **Autoriser Google Drive** in **Paramètres → Google Drive · synchronisation**.

After connection, Pécule checks Drive automatically. A new browser downloads
an existing budget. Each edit is saved immediately in the browser. Drive uploads
start after three seconds without edits or after 30 seconds of continuous edits
when online and ready. Edits during an upload are grouped into the next sync.
Reopening the app or reconnecting checks the saved budget against Drive.
The first upload to an empty Drive requires confirmation. When local and remote
budgets differ without a usable synchronization anchor, choose which version to
keep; there is no automatic merge. A concurrent write can produce a conflict,
requiring another synchronization. Network failures leave local data intact;
retry with **Réessayer la synchronisation** in settings if necessary. If a
synchronization attempt detects missing, expired, or denied Drive access,
Pécule shows an alert and offers Drive authorization in the same section.
Signing out does not erase either budget.

`INVALID_RETURN_URL` and `ORIGIN_FORBIDDEN` generally indicate an unregistered
or mismatched origin. For connection failures, check the Identity URL, server
availability, and browser cookies; for Drive errors, repeat Drive consent.
The server stores the budget in Drive's private application data folder, not
visible in My Drive. Its document size limit is 1 MiB.

Local storage belongs to the browser, not the signed-in Google account. Avoid
sharing a browser with others when budget data must remain private. Keep secure
JSON backups and never commit financial data or credentials.

## Deployment

The server needs Nginx, Certbot with its Nginx plugin, `sudo` and Node.js 20 or newer (24.15 or later in the 24.x line with `--angular`).
Pécule itself is static files: nothing runs after the deployment.

Before the first deployment:

1. Point the DNS record of `pecule.nicolabz.dev` to the server, with ports 80 and 443 open.
2. Register the deployed origin with the Identity server as described above.

Then, from a clone of the repository on the server:

```bash
bash ops/deploy.sh --ssl --email=you@example.org
bash ops/check.sh
```

| Command | Purpose |
| --- | --- |
| `bash ops/deploy.sh` | Test, build and publish a new release; no `sudo` after the first run |
| `bash ops/deploy.sh --angular` | Publish the Angular preview instead of the default Eleventy version |
| `bash ops/deploy.sh --nginx` | Also reinstall the headers after a change in `ops/nginx/` |
| `bash ops/deploy.sh --rollback` | Return to the previous release |
| `bash ops/check.sh` | Check pages, headers, HTTPS and the Identity declaration, without changing anything |
| `bash ops/clean.sh` | Remove Pécule from the server after a confirmation; `--dry-run` only shows the plan |

Pass `--domain=` to `deploy.sh`, or an address to `check.sh`, for another domain. Releases are in
`/var/www/pecule/releases`; the last five are kept and older ones are deleted. A failed build or test leaves the site
unchanged, and an Nginx configuration that fails its test is restored. Once Certbot has added HTTPS, the script keeps
`/etc/nginx/sites-available/pecule` and replaces only `/etc/nginx/snippets/pecule-headers.conf`.

A site first deployed before `ops/nginx/` existed keeps its headers inside the Nginx site file, so `--nginx` does not change
them. The values are the same. To move it to the separate file, clean and deploy again as for a domain change.

`--release` is still accepted but no longer needed: every deployment creates a release.

The Angular preview needs one address per screen. `--angular` adds them only when it writes the Nginx site, so not on a
site already in HTTPS: clean first, then deploy with `--angular --ssl`.

### Remove or change the domain

`ops/clean.sh` removes the Nginx site, its headers file, `/var/www/pecule` and the certificate named in the site
configuration. It keeps a certificate that covers other names or that another site uses. It refuses to touch a
configuration that does not serve `/var/www/pecule`, and restores the site if Nginx rejects the result. Other sites,
Nicolabz Identity, the clone and the budgets are left alone.

Running `deploy.sh` with another `--domain=` is not enough once HTTPS is set up, because it keeps the existing Nginx site.
To change the domain:

1. On every device, synchronize or export the budget: the new address starts with empty storage.
2. Point the DNS record of the new domain to the server, and add its origin to `pecule` in Nicolabz Identity.
3. On the server:

   ```bash
   bash ops/clean.sh
   bash ops/deploy.sh --ssl --domain=new.example.org --email=you@example.org
   bash ops/check.sh https://new.example.org
   ```

4. On every device, open the new address and get the budget back from Google Drive or from the export.

The site is offline between the two commands. Let's Encrypt limits how many certificates one domain can get per week, so
avoid repeating this for the same domain.
