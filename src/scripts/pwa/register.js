const status = document.querySelector('#offlineAvailability');

function showStatus(message) {
  if (status) status.textContent = message;
}

async function registerOfflineWorker() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) {
    showStatus('Mode hors connexion indisponible');
    return;
  }

  try {
    // When reopening offline, the existing worker is sufficient; don't fetch an update.
    if (!navigator.onLine && navigator.serviceWorker.controller) {
      showStatus('Disponible hors connexion');
      return;
    }
    const registration = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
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
