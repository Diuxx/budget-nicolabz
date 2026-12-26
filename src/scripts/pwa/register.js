const status = document.querySelector('#offlineAvailability');

function showStatus(message) {
  if (status) status.textContent = message;
}

/** Offer a prepared release without interrupting an edit: only the user triggers the reload. */
function offerUpdates(registration) {
  const banner = document.querySelector('#updateBanner');
  const button = document.querySelector('#updateReload');
  if (!banner || !button) return;
  let controlled = Boolean(navigator.serviceWorker.controller);
  let reloadRequested = false;

  function showBanner() { banner.hidden = false; }
  function watchInstallation(worker) {
    worker?.addEventListener('statechange', () => {
      // Without an active worker this is the first installation, not an update.
      if (worker.state === 'installed' && registration.active) showBanner();
    });
  }

  if (registration.waiting) showBanner();
  watchInstallation(registration.installing);
  registration.addEventListener('updatefound', () => watchInstallation(registration.installing));

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadRequested) location.reload();
    // Another tab activated the release: this one still runs the previous code.
    else if (controlled) showBanner();
    controlled = true;
  });
  button.addEventListener('click', () => {
    if (!registration.waiting) { location.reload(); return; }
    reloadRequested = true;
    button.disabled = true;
    registration.waiting.postMessage('activate-release');
  });

  // An installed app can stay open for days without the navigation that triggers a check.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !navigator.onLine) return;
    registration.update().catch(error => console.warn('[Pécule] Recherche de mise à jour impossible :', error));
  });
}

async function registerOfflineWorker() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) {
    showStatus('Mode hors connexion indisponible');
    return;
  }

  try {
    // When reopening offline, the existing worker is sufficient; don't fetch an update.
    const registration = !navigator.onLine && navigator.serviceWorker.controller
      ? await navigator.serviceWorker.ready
      : await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
    offerUpdates(registration);
    if (registration.active) {
      showStatus('Disponible hors connexion');
      return;
    }
    const installing = registration.installing;
    function checkInstallation() {
      if (installing?.state === 'redundant' && !registration.active) {
        showStatus('Préparation hors connexion échouée');
      }
    }
    installing?.addEventListener('statechange', checkInstallation);
    checkInstallation();
    await navigator.serviceWorker.ready;
    showStatus('Disponible hors connexion');
  } catch (error) {
    console.error('[Pécule] Préparation hors connexion impossible :', error);
    showStatus(navigator.serviceWorker.controller
      ? 'Disponible hors connexion' : 'Préparation hors connexion échouée');
  }
}

void registerOfflineWorker();
export {};
