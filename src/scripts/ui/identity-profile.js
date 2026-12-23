/** Présentation de la session Nicolabz Identity (aucun accès réseau ici). */
function setText(root, selector, value) {
  const node = root.querySelector(selector);
  if (node) node.textContent = value;
}

function showItem(root, selector, visible) {
  const node = root.querySelector(selector);
  if (node) node.hidden = !visible;
}

function initialLetters(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  return parts.length ? parts.slice(0, 2).map(part => part[0]).join('').toLocaleUpperCase('fr') : '?';
}

function allowedPicture(url) {
  if (typeof url !== 'string') return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.href : null;
  } catch { return null; }
}

/**
 * Les attributs sont utilisés plutôt que les propriétés JS : si le Web Component
 * n'est pas encore défini au moment du retour OAuth, sa mise à niveau reste sûre.
 */
export function renderIdentityProfile(root, { session, checking = false, offline = false, error = null, locallyModified = false, syncing = false, driveReconnectRequired = false, syncFailed = false }) {
  const user = session.authenticated && session.user ? session.user : null;
  const authenticated = Boolean(user);
  const driveConnected = authenticated && session.driveConnected === true;
  const avatar = root.querySelector('#profileAvatar');
  if (avatar) {
    avatar.hidden = !authenticated;
    const name = user?.name || user?.email || '';
    avatar.setAttribute('initials', initialLetters(name));
    avatar.setAttribute('label', authenticated ? `Compte Google de ${name}` : 'Compte Google non connecté');
    const picture = offline ? null : allowedPicture(user?.picture);
    if (picture) avatar.setAttribute('image', picture);
    else avatar.removeAttribute('image');
  }

  const state = offline ? 'offline' : syncing ? 'syncing' : checking && !authenticated ? 'loading' : error ? 'error'
    : authenticated && !driveConnected ? 'attention' : authenticated && syncFailed ? 'error'
    : driveConnected && locallyModified ? 'pending' : authenticated ? 'connected' : 'local';
  const headline = offline ? 'Hors connexion' : state === 'syncing' ? 'Sauvegarde en cours…'
    : state === 'loading' ? 'Vérification…'
    : error ? 'Service indisponible'
    : !authenticated ? 'Mode local'
    : driveReconnectRequired ? 'Drive à réautoriser'
    : !driveConnected ? 'Drive à autoriser'
    : syncFailed ? 'Synchronisation à reprendre'
    : locallyModified ? 'En attente' : 'Synchronisé';
  const indicator = root.querySelector('#saveIndicator');
  if (indicator) {
    indicator.dataset.state = state;
    indicator.title = offline ? 'Hors connexion · budget enregistré localement' : state === 'syncing' ? headline
      : error ? `Connexion au service impossible : ${error}`
      : driveReconnectRequired ? 'Drive à réautoriser dans Paramètres · Sauvegarde locale active'
      : authenticated && !driveConnected ? 'Drive à autoriser dans Paramètres · Sauvegarde locale active'
      : syncFailed ? 'Synchronisation à reprendre dans Paramètres · Sauvegarde locale active'
      : state === 'pending' ? 'Modifications enregistrées localement · en attente de synchronisation'
      : driveConnected ? 'Google connecté · Drive autorisé · Sauvegarde locale active'
      : authenticated ? 'Compte Google connecté · Drive à autoriser · Sauvegarde locale active'
      : 'Budget enregistré localement dans ce navigateur';
  }
  setText(root, '#connection-status', headline);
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
