import { confirmAction } from './alerts.js';
import { renderIdentityProfile, parseIdentitySession } from './identity-profile.js';
import { synchronizeIdentity, getIdentitySyncInfo } from '../services/identity-sync.js';
import * as legacy from '../core/storage.js';

class SupersededRead extends Error {}

const SYNC_DELAY_MS = 3_000;
const MAX_WAIT_MS = 30_000;

export function createIdentityController({model,connection,identityApi,syncChoiceDialog,render,showToast,operations=legacy}){
  const {saveData,normalizeImport,STORAGE_KEY='pecule:budget:v1'}=operations;
  let identityError=null;
  let identityChecking=true;
  let sessionRefreshPromise=null;
  let driveReconnectUserId=null;
  let tracking=false;
  let syncTimer;
  let pendingEdit = null;
  let checkRequested = false;
  let syncFailed=false;
  let syncCancelled=false;
  let resumeAfterOffline=false;
  const isOffline=()=>connection.online===false;

  function requireNetwork(automatic=false) {
    if(!isOffline())return true;
    if(!automatic)showToast('Hors connexion. Cette action nécessite Internet.',true);
    return false;
  }

  function updateOfflineBanner() {
    const banner=document.querySelector('#offlineBanner');
    if(banner)banner.hidden=!isOffline();
  }
  function driveSummary(reconnectRequired) {
    if(isOffline())return 'Hors connexion';
    if(identityChecking)return 'Vérification…';
    if(identityError)return 'Service indisponible';
    if(!connection.sessionState.authenticated)return 'Non connecté';
    if(reconnectRequired)return 'Accès à renouveler';
    if(!connection.sessionState.driveConnected)return 'Accès à autoriser';
    if(connection.busy)return 'Synchronisation…';
    if(syncFailed)return 'À synchroniser';
    return connection.locallyModified?'Modifications en attente':'Connecté';
  }

  function updateDriveStatus() {
    const {authenticated,driveConnected}=connection.sessionState;
    const offline=isOffline();
    updateOfflineBanner();
    const driveReconnectRequired=authenticated&&driveReconnectUserId===connection.sessionState.user?.id;
    document.querySelectorAll('.drive-panel details').forEach(details=>{details.hidden=!(authenticated&&driveConnected);});
    const summary=document.querySelector('#driveSummary');
    if(summary){
      summary.textContent=driveSummary(driveReconnectRequired);
      const driveButton=document.querySelector('[data-setting="drive"]');
      driveButton.textContent=authenticated||identityError||offline?'Gérer':'Connecter';
      document.querySelector('#storageMode').textContent=driveConnected&&!offline?'Local + Drive':'Stockage local';
    }
    const visible={
      'auth-login':!authenticated,
      'auth-drive':authenticated,
      'drive-sync':authenticated&&driveConnected&&(syncFailed||Boolean(identityError)),
      'drive-pull':authenticated&&driveConnected,
      'drive-push':authenticated&&driveConnected,
      'auth-logout':authenticated,
      'auth-drive-disconnect':authenticated&&driveConnected,
    };
    document.querySelectorAll('.drive-panel [data-action]').forEach(button=>{
      const settingsDialog=button.closest('#settings-dialog');
      const syncButton=settingsDialog&&button.dataset.action==='drive-sync';
      button.hidden=syncButton?!(authenticated&&driveConnected):!visible[button.dataset.action];
      button.disabled=offline||identityChecking||connection.busy||(Boolean(identityError)&&button.dataset.action!=='drive-sync');
      if(button.dataset.action==='auth-drive')button.textContent=driveConnected||driveReconnectRequired?'Réautoriser Google Drive':'Autoriser Google Drive';
      if(button.dataset.action==='drive-sync')button.textContent=syncFailed||identityError?'Réessayer la synchronisation':'Synchroniser';
    });
    const indicator=document.querySelector('#driveStatus');
    if (indicator) {
      indicator.classList.toggle('connected',!offline&&driveConnected&&!syncFailed&&!identityError);
      indicator.textContent=offline ? 'Hors connexion · budget enregistré localement'
        : identityError ? `Service indisponible : ${identityError}`
        : !connection.sessionState.authenticated ? 'Compte Google non connecté'
        : driveReconnectRequired ? 'Compte connecté · réautorisation Drive requise'
        : !connection.sessionState.driveConnected ? 'Compte connecté · autorisation Drive requise'
        : syncFailed ? 'Synchronisation à reprendre dans les paramètres'
        : connection.busy ? 'Synchronisation en cours…'
        : connection.locallyModified ? 'Modifications en attente'
        : 'Google Drive connecté · prêt à synchroniser';
      const meta=document.querySelector('#driveMeta');
      const anchor=getIdentitySyncInfo({ storage:localStorage, appId:identityApi.appId, userId:connection.sessionState.user?.id });
      if (meta) meta.textContent=anchor
        ? `Dernière synchronisation confirmée : ${new Date(anchor.updatedAt).toLocaleString('fr-FR')} · version ${anchor.version}`
        : 'Aucune synchronisation confirmée sur cet appareil pour ce compte.';
    }
    updateProfile();
  }

  function updateProfile() {
    renderIdentityProfile(document, {
      session: connection.sessionState,
      offline:isOffline(),
      checking: identityChecking,
      error: identityError,
      locallyModified:connection.locallyModified,
      syncing:connection.busy || (checkRequested && canSync()),
      driveReconnectRequired:connection.sessionState.authenticated&&driveReconnectUserId===connection.sessionState.user?.id,
      syncFailed,
    });
  }

  function refreshSession() {
    if(isOffline()) {
      updateDriveStatus();
      return Promise.resolve(connection.sessionState);
    }
    // Une seule requête simultanée, même si l'onglet reprend le focus au retour OAuth.
    if (sessionRefreshPromise) return sessionRefreshPromise;
    identityChecking=true;
    updateDriveStatus();
    sessionRefreshPromise=(async()=>{
      try {
        const previous=connection.sessionState;
        const session=parseIdentitySession(await identityApi.getSession());
        if(isOffline())return connection.sessionState;
        if(session.authenticated&&previous.authenticated&&session.user.id===previous.user?.id&&previous.driveConnected&&!session.driveConnected) {
          driveReconnectUserId=session.user.id;
          showToast('Accès Drive perdu. Réautorisez Google Drive dans Paramètres.',true);
        }
        if(session.authenticated&&session.user.id===driveReconnectUserId)session.driveConnected=false;
        else driveReconnectUserId=null;
        connection.sessionState=session;
        identityError=null;
        const shouldResume = (resumeAfterOffline && !syncCancelled)
          || !previous.authenticated || !previous.driveConnected
          || previous.user?.id!==session.user?.id
          || (syncFailed && !syncCancelled && !connection.busy);
        resumeAfterOffline=false;
        if (tracking && session.authenticated && session.driveConnected && shouldResume) {
          checkRequested = true;
        }
      } catch(error) {
        // Une indisponibilité de l’API ne prouve pas que Google a déconnecté l'utilisateur.
        identityError=error.message;
        if(!isOffline())console.error('[Pécule] Échec de vérification de session Nicolabz Identity :', error);
      } finally {
        identityChecking=false;
        sessionRefreshPromise=null;
        armSyncTimer();
        updateDriveStatus();
      }
      return connection.sessionState;
    })();
    return sessionRefreshPromise;
  }

  /** Le paramètre de callback OAuth n'est pas une preuve d'authentification. */
  function consumeAuthResult() {
    const url=new URL(location.href);
    const result=url.searchParams.get('auth');
    if (result===null) return null;
    url.searchParams.delete('auth');
    history.replaceState(null,'',url.pathname+url.search+url.hash);
    return result;
  }

  function returnUrl() {
    // Le serveur vérifie l'origine et le chemin de retour autorisés.
    const url=new URL(location.href);
    url.searchParams.delete('auth');
    return url.href;
  }
  function startLogin() {if(requireNetwork())location.assign(identityApi.loginUrl(returnUrl()));}
  function startDriveConsent() {
    if(!requireNetwork())return;
    if (!connection.sessionState.authenticated) {startLogin();return;}
    location.assign(identityApi.driveConsentUrl(returnUrl()));
  }
  async function logout() {
    if(!requireNetwork())return;
    if(connection.busy) {showToast('Attendez la fin de la synchronisation.',true);return;}
    try {
      await identityApi.logout();
      connection.sessionState={authenticated:false,user:null,driveConnected:false};
      driveReconnectUserId=null;
      identityError=null;
      syncFailed=false;
      syncCancelled=false;
      connection.locallyModified=false;
      updateDriveStatus();
      showToast('Compte déconnecté. Le budget local est conservé.');
    } catch(error) {showToast(`Déconnexion : ${error.message}`,true);}
  }
  async function disconnectDrive() {
    if(!requireNetwork())return;
    if(connection.busy) {showToast('Attendez la fin de la synchronisation.',true);return;}
    if (!await confirmAction('Dissocier l’autorisation Drive ? Les fichiers Drive ne seront pas supprimés.')) return;
    try {
      await identityApi.disconnectDrive();
      await refreshSession();
      showToast('Accès Drive dissocié. Le budget local est conservé.');
    } catch(error) {showToast(`Drive : ${error.message}`,true);}
  }

  function requestSyncChoice({type,message}) {
    return new Promise(resolve=>{
      syncChoiceDialog.label=type==='empty'?'Créer une sauvegarde Drive':'Conflit de sauvegardes';
      syncChoiceDialog.querySelector('#syncChoiceText').textContent=message;
      syncChoiceDialog.querySelector('[data-sync-choice="remote"]').hidden=type==='empty';
      syncChoiceDialog.querySelector('[data-sync-choice="local"]').textContent=type==='empty'?'Créer sur Google Drive':'Conserver la version locale (écraser Drive)';
      const controller=new AbortController();
      let finished=false;
      const finish=choice=>{
        if(finished)return;
        finished=true;
        controller.abort();
        syncChoiceDialog.open=false;
        resolve(choice);
      };
      syncChoiceDialog.querySelectorAll('[data-sync-choice]').forEach(button=>{
        button.addEventListener('click',()=>finish(button.dataset.syncChoice),{signal:controller.signal});
      });
      syncChoiceDialog.addEventListener('wa-hide',()=>finish('cancel'),{signal:controller.signal});
      syncChoiceDialog.open=true;
    });
  }
  function scheduleAutomaticSync() {
    checkRequested = false;
    const now = Date.now();
    const firstEdit = pendingEdit?.firstEdit ?? now;
    pendingEdit = {
      firstEdit,
      due: Math.min(now + SYNC_DELAY_MS, firstEdit + MAX_WAIT_MS),
      serialized: connection.syncing ? JSON.stringify(model.data) : null,
    };
    armSyncTimer();
  }

  function canSync() {
    const session = connection.sessionState;
    return !isOffline() && !connection.busy && !identityChecking && !identityError
      && !model.loadError && session.authenticated && session.driveConnected;
  }

  function armSyncTimer() {
    clearTimeout(syncTimer);
    if (!canSync() || (!pendingEdit && !checkRequested)) return;
    // Focus and session checks must not restart the debounce window.
    const delay = checkRequested ? 0 : Math.max(0, pendingEdit.due - Date.now());
    syncTimer = setTimeout(() => {
      if (canSync()) void driveAction('auto', true);
    }, delay);
  }

  async function driveAction(mode,automatic=false) {
    if(!requireNetwork(automatic))return;
    if (connection.busy) return;
    if (model.loadError) {if(!automatic)showToast('Importez une sauvegarde valide avant de synchroniser.',true);return;}
    if (!connection.sessionState.authenticated) {startLogin();return;}
    if (!connection.sessionState.driveConnected) {startDriveConsent();return;}
    clearTimeout(syncTimer);
    pendingEdit = null;
    checkRequested = false;
    syncFailed=false;
    syncCancelled=false;
    connection.busy=true;
    connection.syncing=true;
    updateDriveStatus();
    const userId=connection.sessionState.user.id;
    let expectedLocal;
    let expectedModel;
    const assertCurrent=()=>{
      if(isOffline())throw new Error('Connexion interrompue.');
      if(!connection.sessionState.authenticated||connection.sessionState.user?.id!==userId||!connection.sessionState.driveConnected||
        localStorage.getItem(STORAGE_KEY)!==(pendingEdit?.serialized ?? expectedLocal)||
        JSON.stringify(model.data)!==(pendingEdit?.serialized ?? expectedModel)) {
        throw new Error('La session ou le budget local a changé. Rechargez la page avant de synchroniser.');
      }
    };
    try {
      expectedLocal=localStorage.getItem(STORAGE_KEY);
      expectedModel=JSON.stringify(model.data);
      const snapshot = JSON.parse(expectedModel);
      const currentSession=parseIdentitySession(await identityApi.getSession());
      if(isOffline())throw new Error('Connexion interrompue.');
      if(currentSession.authenticated&&currentSession.user.id===userId&&!currentSession.driveConnected) {
        connection.sessionState=currentSession;
        throw Object.assign(new Error('Autorisation Google Drive indisponible.'),{code:'DRIVE_NOT_CONNECTED'});
      }
      if(!currentSession.authenticated||currentSession.user.id!==userId) {
        connection.sessionState=currentSession;
        throw new Error('La session Google a changé. Vérifiez le compte avant de synchroniser.');
      }
      identityError=null;
      assertCurrent();
      if(expectedLocal!==null&&JSON.stringify(JSON.parse(expectedLocal))!==expectedModel) {
        throw new Error('Le budget a changé dans un autre onglet. Rechargez la page avant de synchroniser.');
      }
      const result=await synchronizeIdentity({
        api:identityApi,
        userId,
        mode,
        storage:localStorage,
        normalize:normalizeImport, getData:()=>snapshot,
        localDataMissing:expectedLocal===null,
        assertCurrent,
        setData: incoming => {
          // A download must never replace a newer edit made during the read.
          if (pendingEdit) throw new SupersededRead();
          saveData(incoming);
          model.data = incoming;
          expectedLocal = localStorage.getItem(STORAGE_KEY);
          expectedModel = JSON.stringify(model.data);
          render();
        },
        choose: async request => {
          if (pendingEdit) throw new SupersededRead();
          const choice = await requestSyncChoice(request);
          if (pendingEdit) throw new SupersededRead();
          return choice;
        },
      });
      const messages={
        created:'Première sauvegarde créée dans Google Drive.',
        uploaded:'Budget enregistré dans Google Drive.',
        downloaded:'Budget Google Drive restauré localement.',
        identical:'Votre budget local et Drive sont identiques.',
        cancel:'Synchronisation annulée : aucune donnée remplacée.',
      };
      connection.locallyModified=Boolean(pendingEdit)||result==='cancel';
      syncFailed=result==='cancel';
      syncCancelled=result==='cancel';
      if(!automatic||result==='cancel')showToast(messages[result]||'Synchronisation terminée.');
      updateDriveStatus();
    } catch(error) {
      if (error instanceof SupersededRead) return;
      syncFailed=true;
      connection.locallyModified=true;
      if(isOffline())showToast('Connexion interrompue · budget local conservé.',true);
      else if(error.code==='SYNC_CONFLICT')showToast('Conflit : Drive a changé pendant l’enregistrement. Relancez la synchronisation pour choisir la version.',true);
      else if(error.code==='DRIVE_RECONNECT_REQUIRED'||error.code==='DRIVE_NOT_CONNECTED'||error.code==='DRIVE_ACCESS_DENIED') {
        if(connection.sessionState.user?.id===userId) {
          driveReconnectUserId=userId;
          connection.sessionState={...connection.sessionState,driveConnected:false};
          await refreshSession();
        }
        showToast('Accès Drive refusé ou expiré. Réautorisez Google Drive dans Paramètres.',true);
      } else showToast(`Google Drive : ${error.message}`,true);
    } finally {
      connection.syncing=false;
      connection.busy=false;
      updateDriveStatus();
      armSyncTimer();
    }
  }



  function handleOffline() {
    connection.online=false;
    resumeAfterOffline=true;
    updateDriveStatus();
  }

  async function handleOnline() {
    connection.online=true;
    identityChecking=true;
    updateDriveStatus();
    // An in-flight check may have failed just before the network returned.
    const outstanding=sessionRefreshPromise;
    if(outstanding)await outstanding;
    if(!isOffline())await refreshSession();
  }

  function startSessionTracking(){
    if(tracking)return;
    tracking=true;
    connection.online=navigator.onLine;
    window.addEventListener('offline',handleOffline);
    window.addEventListener('online',()=>{void handleOnline();});
    const authResult=consumeAuthResult();void refreshSession().then(session=>{if(!isOffline()&&authResult==='connected'&&!session.authenticated&&!identityError)showToast('Connexion Google à vérifier.',true);});
    window.addEventListener('pageshow',event=>{if(event.persisted)void refreshSession();});window.addEventListener('focus',()=>{void refreshSession();});
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void refreshSession();});
    document.querySelector('#profileMenu')?.addEventListener('toggle',event=>{
      if(event.currentTarget.open)void refreshSession();
    });
  }
  return {updateDriveStatus,refreshSession,startLogin,startDriveConsent,logout,disconnectDrive,driveAction,startSessionTracking,scheduleAutomaticSync};
}
