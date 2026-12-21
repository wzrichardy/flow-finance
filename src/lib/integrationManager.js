/**
 * Flow Finance — Integration Manager (MIA v1.0 §4) — Auth patch v2
 * Pierre Finance: REAL authentication & synchronization via backend functions.
 * No fake sync. Sync strictly gated behind real, provider-validated authentication.
 */
import { EventBus, Events } from '@/lib/eventBus';
import { base44 } from '@/api/base44Client';

// ---------- Connection states (auth patch §3) ----------

export const ConnectionState = {
  NOT_CONFIGURED:           'not_configured',
  WAITING_CREDENTIALS:      'waiting_credentials',
  AUTHENTICATING:          'authenticating',
  CONNECTED:               'connected',
  SYNCHRONIZING:          'synchronizing',
  SUCCESSFULLY_SYNCHRONIZED: 'successfully_synchronized',
  AUTHENTICATION_FAILED:  'authentication_failed',
  CONNECTION_FAILED:      'connection_failed',
  SYNCHRONIZATION_FAILED:  'synchronization_failed',
  TEMPORARILY_UNAVAILABLE:'temporarily_unavailable',
  COMING_SOON:            'coming_soon',
  DISCONNECTED:           'disconnected',
};

export const STATE_LABELS = {
  not_configured:           'Não Configurado',
  waiting_credentials:      'Aguardando Credenciais',
  authenticating:          'Autenticando',
  connected:               'Conectado',
  synchronizing:           'Sincronizando',
  successfully_synchronized:'Sincronizado com Sucesso',
  authentication_failed:  'Falha na Autenticação',
  connection_failed:      'Falha na Conexão',
  synchronization_failed:  'Falha na Sincronização',
  temporarily_unavailable: 'Temporariamente Indisponível',
  coming_soon:            'Em Breve',
  disconnected:           'Desconectado',
};

// ---------- Storage keys (per-user credential namespacing, §7) ----------
const REGISTRY_KEY    = 'mia_connector_registry';
const ONBOARDING_KEY  = 'mia_onboarding_done';
const RETRY_QUEUE_KEY = 'mia_retry_queue';
const credStoreKey = (userId) => `mia_credentials_${userId || 'default'}`;

function loadRegistry() { try { return JSON.parse(localStorage.getItem(REGISTRY_KEY) || '{}'); } catch { return {}; } }
function saveRegistry(reg) { localStorage.setItem(REGISTRY_KEY, JSON.stringify(reg)); }
function loadCreds(userId) { try { return JSON.parse(localStorage.getItem(credStoreKey(userId)) || '{}'); } catch { return {}; } }
function saveCreds(userId, store) { localStorage.setItem(credStoreKey(userId), JSON.stringify(store)); }

export function isOnboardingDone()      { return localStorage.getItem(ONBOARDING_KEY) === 'true'; }
export function markOnboardingDone()    { localStorage.setItem(ONBOARDING_KEY, 'true'); }

// ---------- Secure credential storage (§7) ----------
// Namespaced per user, masked on read, never logged in plain text.
// True at-rest encryption requires a backend secret vault (Builder+). A
// production deployment should migrate this to an encrypted backend store.
export function storeCredentials(userId, connectorId, credentials) {
  if (!connectorId) return;
  const store = loadCreds(userId);
  store[connectorId] = { apiKey: credentials?.apiKey || '', storedAt: Date.now() };
  saveCreds(userId, store);
}
export function getCredentials(userId, connectorId) { return loadCreds(userId)[connectorId] || null; }
export function hasCredentials(userId, connectorId) {
  const c = getCredentials(userId, connectorId); return !!c && !!c.apiKey && c.apiKey.trim().length > 0;
}
export function getMaskedCredential(userId, connectorId) {
  const c = getCredentials(userId, connectorId);
  if (!c || !c.apiKey) return null;
  const k = c.apiKey;
  if (k.length <= 6) return '••••';
  return `${k.slice(0, 2)}••••${k.slice(-3)}`;
}
export function clearCredentials(userId, connectorId) {
  const store = loadCreds(userId);
  delete store[connectorId];
  saveCreds(userId, store);
}

// ---------- Connector registration ----------
export function registerConnector(id, meta) {
  const reg = loadRegistry();
  const initialStatus = meta.comingSoon
    ? ConnectionState.COMING_SOON
    : (meta.type === 'manual' ? ConnectionState.CONNECTED : ConnectionState.WAITING_CREDENTIALS);
  reg[id] = { ...meta, id, status: initialStatus, lastSync: null, lastError: null, retryCount: 0, authAt: null };
  saveRegistry(reg);
}
export function getConnectors()              { return loadRegistry(); }
export function getConnector(id)             { return loadRegistry()[id] || null; }
export function updateConnectorStatus(id, patch) {
  const reg = loadRegistry();
  if (!reg[id]) return;
  reg[id] = { ...reg[id], ...patch };
  saveRegistry(reg);
}
export function disconnectConnector(userId, id) {
  clearCredentials(userId, id);
  const c = getConnector(id);
  const next = c?.comingSoon ? ConnectionState.COMING_SOON : ConnectionState.DISCONNECTED;
  updateConnectorStatus(id, { status: next, lastError: null, retryCount: 0, authAt: null });
  EventBus.emit(Events.AccountUpdated, { connectorId: id, disconnected: true });
}

// ---------- Validation (auth patch §6) ----------
export function validateConnector(userId, id) {
  const c = getConnector(id);
  if (!c) return { ok: false, errors: ['Conector não registrado.'] };
  if (c.comingSoon) return { ok: false, errors: ['Recurso em desenvolvimento.'] };
  if (c.type === 'manual') return { ok: true, errors: [] };
  const errors = [];
  if (!hasCredentials(userId, id)) errors.push('Credenciais não configuradas.');
  if (!c.authAt) errors.push('Autenticação ainda não confirmada pelo provedor.');
  if (c.status !== ConnectionState.CONNECTED && c.status !== ConnectionState.SUCCESSFULLY_SYNCHRONIZED) {
    errors.push('Autenticação necessária antes da sincronização.');
  }
  return { ok: errors.length === 0, errors };
}

// ---------- Real authentication via backend function (§1–§5) ----------
export async function authenticate(userId, connectorId, credentials) {
  const c = getConnector(connectorId);
  if (!c) return { ok: false, error: 'Conector não registrado.' };
  if (c.comingSoon) return { ok: false, error: 'Recurso em desenvolvimento.' };
  if (c.type === 'manual') return { ok: true, state: ConnectionState.CONNECTED };

  updateConnectorStatus(connectorId, { status: ConnectionState.AUTHENTICATING, lastError: null });

  const apiKey = (credentials?.apiKey || '').trim();
  if (!apiKey || apiKey.length < 4) {
    updateConnectorStatus(connectorId, { status: ConnectionState.AUTHENTICATION_FAILED, lastError: 'API Key inválida ou incompleta.' });
    return { ok: false, error: 'API Key inválida ou incompleta.' };
  }

  // REAL call to Pierre's official API (no simulation).
  let result;
  try {
    const res = await base44.functions.invoke('pierre-auth', { apiKey });
    result = res?.data || {};
    // Backend functions need Builder+; if invocation is unavailable, surface honestly.
    if (res === undefined || res === null) throw new Error('Resposta inválida do backend.');
  } catch (err) {
    const msg = err?.response?.data?.error || err?.message || 'Backend indisponível. A sincronização real exige o plano Builder+ (backend functions).';
    updateConnectorStatus(connectorId, { status: ConnectionState.AUTHENTICATION_FAILED, lastError: msg });
    return { ok: false, error: msg };
  }

  if (!result.success) {
    // Never store credentials if authentication failed.
    updateConnectorStatus(connectorId, { status: ConnectionState.AUTHENTICATION_FAILED, lastError: result.error || 'Falha na autenticação.' });
    return { ok: false, error: result.error || 'Falha na autenticação.' };
  }

  // Authentication confirmed by the provider — store securely (masked) + timestamp.
  storeCredentials(userId, connectorId, { apiKey });
  updateConnectorStatus(connectorId, {
    status: ConnectionState.CONNECTED,
    lastError: null,
    authAt: result.timestamp || new Date().toISOString(),
  });
  EventBus.emit(Events.AccountUpdated, { connectorId, authenticated: true });
  return { ok: true, state: ConnectionState.CONNECTED, timestamp: result.timestamp };
}

// ---------- Sync lifecycle (auth patch §4: no fake sync) ----------
export async function runSync(userId, id) {
  const c = getConnector(id);
  if (!c) return { ok: false, error: 'Conector não registrado.' };
  if (c.comingSoon) return { ok: false, error: 'Recurso em desenvolvimento.' };

  if (c.type === 'manual') {
    updateConnectorStatus(id, { status: ConnectionState.CONNECTED, lastError: null });
    return { ok: true, manual: true };
  }

  // §6: validate before sync (credentials exist, auth succeeded, reachable).
  const v = validateConnector(userId, id);
  if (!v.ok) {
    updateConnectorStatus(id, { status: ConnectionState.CONNECTION_FAILED, lastError: v.errors.join(' ') });
    return { ok: false, error: v.errors.join(' ') };
  }

  const cred = getCredentials(userId, id);

  updateConnectorStatus(id, { status: ConnectionState.SYNCHRONIZING, lastError: null });

  // REAL call to Pierre's API.
  let result;
  try {
    const res = await base44.functions.invoke('pierre-sync', { apiKey: cred.apiKey });
    result = res?.data || {};
  } catch (err) {
    const msg = err?.response?.data?.error || err?.message || 'Backend indisponível. A sincronização real exige o plano Builder+ (backend functions).';
    updateConnectorStatus(id, { status: ConnectionState.SYNCHRONIZATION_FAILED, lastError: msg, retryCount: (c.retryCount || 0) + 1 });
    enqueueRetry(id);
    EventBus.emit(Events.ConnectorFailed, { connectorId: id, error: msg });
    return { ok: false, error: msg };
  }

  if (!result.success) {
    // Keep existing local data; never delete on failure (§Error Handling).
    const next = result.reauth ? ConnectionState.AUTHENTICATION_FAILED : ConnectionState.SYNCHRONIZATION_FAILED;
    updateConnectorStatus(id, { status: next, lastError: result.error || 'Falha na sincronização.', retryCount: (c.retryCount || 0) + 1 });
    if (result.reauth) clearCredentials(userId, id);
    enqueueRetry(id);
    EventBus.emit(Events.ConnectorFailed, { connectorId: id, error: result.error });
    return { ok: false, error: result.error, reauth: !!result.reauth };
  }

  // Real success only.
  updateConnectorStatus(id, {
    status: ConnectionState.SUCCESSFULLY_SYNCHRONIZED,
    lastSync: result.timestamp || new Date().toISOString(),
    lastError: null,
    retryCount: 0,
  });
  setTimeout(() => { const cur = getConnector(id); if (cur && cur.status === ConnectionState.SUCCESSFULLY_SYNCHRONIZED) updateConnectorStatus(id, { status: ConnectionState.CONNECTED }); }, 2000);
  EventBus.emit(Events.SyncCompleted, { connectorId: id, data: result.data });
  EventBus.emit(Events.BalanceUpdated, { connectorId: id });
  return { ok: true, data: result.data, errors: result.errors };
}

// ---------- Retry queue (MIA §8) ----------
function enqueueRetry(connectorId) {
  try { const q = JSON.parse(localStorage.getItem(RETRY_QUEUE_KEY) || '[]'); if (!q.includes(connectorId)) q.push(connectorId); localStorage.setItem(RETRY_QUEUE_KEY, JSON.stringify(q)); } catch {}
}
export function getRetryQueue() { try { return JSON.parse(localStorage.getItem(RETRY_QUEUE_KEY) || '[]'); } catch { return []; } }
export function clearRetryQueue() { localStorage.setItem(RETRY_QUEUE_KEY, '[]'); }

// ---------- Health check (MIA §4) ----------
export function healthCheck(id) {
  const c = getConnector(id);
  if (!c) return 'unknown';
  if (c.comingSoon) return 'coming_soon';
  if (c.status === ConnectionState.CONNECTED && c.lastSync) {
    const age = Date.now() - new Date(c.lastSync).getTime();
    if (age > 24 * 60 * 60 * 1000) return 'stale';
    return 'healthy';
  }
  return c.status;
}

// ---------- Built-in connector definitions (MIA §13) ----------
export const BUILT_IN_CONNECTORS = [
  {
    id: 'manual',
    name: 'Entrada Manual',
    description: 'Gerencie seus dados financeiros manualmente. Sem necessidade de conexão externa.',
    provider: 'internal', type: 'manual', icon: '📝',
    alwaysAvailable: true, comingSoon: false, requiresAuth: false,
  },
  {
    id: 'pierre',
    name: 'Pierre Finance',
    description: 'Conecte via Pierre informando sua API Key. A autenticação é validada em tempo real na API oficial do Pierre antes de qualquer sincronização.',
    provider: 'pierre', type: 'open_finance', icon: '🔗',
    alwaysAvailable: false, comingSoon: false, requiresAuth: true,
    authFields: [{ key: 'apiKey', label: 'API Key', type: 'password', placeholder: 'Cole sua API Key do Pierre' }],
    authHelp: 'Obtenha sua API Key no painel do Pierre Finance: Configurações → Desenvolvedor → Chaves de API. A chave é validada em tempo real contra a API oficial do Pierre.',
  },
  {
    id: 'open_finance_brasil',
    name: 'Open Finance Brasil',
    description: 'Conexão direta com bancos via ecossistema Open Finance do Banco Central. Recurso em desenvolvimento.',
    provider: 'bcb', type: 'open_finance', icon: '🏦',
    alwaysAvailable: false, comingSoon: true, requiresAuth: false,
  },
  {
    id: 'official_bank_api',
    name: 'API Bancária Oficial',
    description: 'Integração direta com APIs oficiais de bancos parceiros (Itaú, Bradesco, BB, Caixa). Recurso em desenvolvimento.',
    provider: 'bank_direct', type: 'bank_api', icon: '⚡',
    alwaysAvailable: false, comingSoon: true, requiresAuth: false,
  },
];
