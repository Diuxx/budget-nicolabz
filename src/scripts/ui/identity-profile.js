/** Présentation de la session Nicolabz Identity (aucun accès réseau ici). */
function setText(root, selector, value) {
  const node = root.querySelector(selector);
  if (node) node.textContent = value;
}

function showItem(root, selector, visible) {
  const node = root.querySelector(selector);
  if (node) node.hidden = !visible;
}

function allowedPicture(url) {
  if (typeof url !== 'string') return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.href : null;
  } catch { return null; }
}

/** The initial stays visible until the picture loads, or when it fails. */
function renderAvatar(avatar, name, picture) {
  avatar.textContent = Array.from(name)[0]?.toLocaleUpperCase('fr') ?? '';
  if (!picture) return;
  const image = document.createElement('img');
  image.alt = '';
  image.referrerPolicy = 'no-referrer';
  image.src = picture;
  avatar.append(image);
}

/** Selects the wording shared by the Nicolabz applications. */
function selectSyncState({ authenticated, driveConnected, checking, offline, error, locallyModified, syncing, driveReconnectRequired, syncFailed }) {
  const states = window.nicolabzComponents.syncStates;
  if (offline) return states.offline;
  if (syncing) return states.syncing;
  if (checking && !authenticated) return states.checking;
  if (error) return states.unavailable;
  if (!authenticated) return states.local;
  if (driveReconnectRequired) return states.driveExpired;
  if (!driveConnected) return states.driveRequired;
  if (syncFailed) return states.failed;
  return locallyModified ? states.pending : states.synced;
}

export function renderIdentityProfile(root, { session, checking = false, offline = false, error = null, locallyModified = false, syncing = false, driveReconnectRequired = false, syncFailed = false }) {
  const user = session.authenticated && session.user ? session.user : null;
  const authenticated = Boolean(user);
  const driveConnected = authenticated && session.driveConnected === true;
  const avatar = root.querySelector('#profileAvatar');
  if (avatar) {
    avatar.hidden = !authenticated;
    renderAvatar(avatar, user?.name || user?.email || '', offline ? null : allowedPicture(user?.picture));
  }

  const { label, tone } = selectSyncState({
    authenticated, driveConnected, checking, offline, error, locallyModified, syncing, driveReconnectRequired, syncFailed,
  });
  const indicator = root.querySelector('#saveIndicator');
  if (indicator) indicator.dataset.state = tone ?? '';
  setText(root, '#connection-status', label);
  setText(root, '#profileName', user?.name || (offline ? 'Mode hors connexion' : checking ? 'Vérification de la session…' : error ? 'Service indisponible' : 'Non connecté'));
  setText(root, '#profileEmail', user?.email || (offline ? 'Session à vérifier au retour du réseau' : error ? error : 'Connexion via Nicolabz Identity'));
  setText(root, '#profileDriveState', offline ? 'Données locales · synchronisation suspendue' : driveReconnectRequired ? 'Drive à réautoriser dans Paramètres'
    : authenticated && !driveConnected ? 'Drive à autoriser dans Paramètres'
    : syncFailed ? 'Synchronisation à reprendre dans Paramètres'
    : driveConnected ? (locallyModified ? 'Drive autorisé · modifications locales à envoyer' : 'Drive autorisé · synchronisation automatique')
    : 'Drive non connecté');

  showItem(root, '#profileLogin', !offline && !authenticated && !checking);
  showItem(root, '#profileLogoutDivider', !offline && authenticated);
  showItem(root, '#profileLogout', !offline && authenticated);
}

/** Empêche qu'un résultat de session incomplet soit affiché comme une connexion valide. */
export function parseIdentitySession(payload) {
  const id = payload?.user?.id;
  const validId = (typeof id === 'number' && Number.isSafeInteger(id) && id > 0)
    || (typeof id === 'string' && id.length > 0);
  if (!payload || payload.authenticated !== true || !payload.user || !validId) {
    return { authenticated: false, user: null, driveConnected: false };
  }
  return {
    authenticated: true,
    user: {
      id: payload.user.id,
      name: typeof payload.user.name === 'string' ? payload.user.name : '',
      email: typeof payload.user.email === 'string' ? payload.user.email : '',
      picture: typeof payload.user.picture === 'string' ? payload.user.picture : '',
    },
    driveConnected: payload.driveConnected === true,
  };
}
