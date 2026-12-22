import { normalizeImport } from '../core/storage.js';
import { digestData } from '../core/sync-plan.js';

const ANCHOR_PREFIX = 'marge:identity:anchor:v1:';
export const identityAnchorKey = (appId, userId) => `${ANCHOR_PREFIX}${appId}:${userId}`;

function readAnchor(storage, appId, userId) {
  try { return JSON.parse(storage.getItem(identityAnchorKey(appId, userId)) || 'null'); }
  catch { return null; }
}

function writeAnchor(storage, appId, userId, version, digest) {
  storage.setItem(identityAnchorKey(appId, userId), JSON.stringify({
    version, digest, updatedAt: new Date().toISOString(),
  }));
}

function validateSavedVersion(saved, previousVersion) {
  if (!Number.isSafeInteger(saved?.version) || saved.version <= previousVersion) {
    throw new Error('Google Drive n’a pas confirmé la nouvelle version.');
  }
}

export function getIdentitySyncInfo({ storage, appId, userId }) {
  if (!userId) return null;
  return readAnchor(storage, appId, userId);
}

/**
 * Ne jamais écraser des modifications concurrentes sans confirmation.
 * Le numéro de version serveur est toujours réutilisé sur PUT (CAS / 409).
 */
export function decideIdentitySync({ anchor, remoteVersion, localDigest, remoteDigest, mode = 'auto' }) {
  if (localDigest === remoteDigest) return 'identical';
  if (mode !== 'auto') return 'conflict';
  if (!anchor || !Number.isInteger(anchor.version) || typeof anchor.digest !== 'string') return 'conflict';
  const localChanged = localDigest !== anchor.digest;
  const remoteChanged = remoteVersion !== anchor.version || remoteDigest !== anchor.digest;
  if (localChanged && remoteChanged) return 'conflict';
  if (remoteChanged) return 'remote';
  if (localChanged) return 'local';
  return 'conflict';
}

/**
 * Appelle la même API que les autres applications nicolabz (namespace « pecule »).
 * Les fichiers Drive restent gérés par nodjs-google-auth, pas par Pécule.
 */
export async function synchronizeIdentity({ api, userId, getData, setData, choose, storage, mode = 'auto', localDataMissing = false, normalize = normalizeImport, assertCurrent = () => {} }) {
  if (!userId) throw new Error('Une session Google valide est nécessaire.');
  const localData = normalize(getData());
  const localDigest = await digestData(localData);
  const remote = await api.readBudget();
  assertCurrent();
  if (!Number.isSafeInteger(remote.version) || remote.version < 0) throw new Error('Version Drive invalide.');

  if (remote.data === null) {
    if (remote.version !== 0) throw new Error('Réponse Drive incohérente.');
    const choice = await choose({ type: 'empty', message: 'Aucune sauvegarde Pécule sur Google Drive. Envoyer les données de ce navigateur ?' });
    if (choice !== 'local') return 'cancel';
    assertCurrent();
    const saved = await api.saveBudget(0, localData);
    assertCurrent();
    validateSavedVersion(saved, 0);
    writeAnchor(storage, api.appId, userId, saved.version, localDigest);
    return 'created';
  }

  const remoteData = normalize(remote.data);
  const remoteDigest = await digestData(remoteData);
  const anchor = readAnchor(storage, api.appId, userId);
  let decision = mode === 'auto' && localDataMissing && !anchor
    ? 'remote'
    : decideIdentitySync({ anchor, remoteVersion: remote.version, localDigest, remoteDigest, mode });

  const upgradesRemote = localData.version === 2 && remote.data.version !== 2;
  if (decision === 'conflict' || (decision === 'local' && upgradesRemote)) {
    const message = mode === 'pull'
      ? 'Remplacer le budget enregistré dans ce navigateur par celui de Google Drive ?'
      : mode === 'push'
        ? 'Remplacer le budget Google Drive par les données de ce navigateur ?'
        : 'Les deux budgets diffèrent. Choisis la version à conserver (aucune fusion automatique).';
    decision = await choose({ type: 'conflict', message: message + (upgradesRemote ? ' Envoyer le budget local convertira Drive au format v2, incompatible avec les anciennes versions de Pécule.' : '') });
  }

  assertCurrent();
  if (decision === 'cancel') return 'cancel';
  if (decision === 'identical') {
    writeAnchor(storage, api.appId, userId, remote.version, remoteDigest);
    return 'identical';
  }
  if (decision === 'remote') {
    // setData doit terminer la sauvegarde locale avant d'acter la synchronisation.
    await setData(remoteData);
    assertCurrent();
    writeAnchor(storage, api.appId, userId, remote.version, remoteDigest);
    return 'downloaded';
  }
  if (decision === 'local') {
    const saved = await api.saveBudget(remote.version, localData);
    assertCurrent();
    validateSavedVersion(saved, remote.version);
    writeAnchor(storage, api.appId, userId, saved.version, localDigest);
    return 'uploaded';
  }
  throw new Error('Choix de synchronisation non reconnu.');
}

/** Référence la nouvelle version distante après une remise à zéro volontaire. */
export async function markIdentitySynced({ storage, appId, userId, version, data, normalize = normalizeImport }) {
  if (!userId || !Number.isSafeInteger(version) || version < 0) throw new Error('Référence Drive invalide.');
  writeAnchor(storage, appId, userId, version, await digestData(normalize(data)));
}
