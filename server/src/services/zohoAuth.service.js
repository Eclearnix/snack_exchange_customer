import crypto from 'node:crypto';
import ZohoConnection from '../models/ZohoConnection.js';
import ZohoOAuthState from '../models/ZohoOAuthState.js';
import ZohoSyncLog from '../models/ZohoSyncLog.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { decryptZohoToken, encryptZohoToken } from '../utils/zohoCrypto.js';

const DEFAULT_ACCOUNTS_URL = 'https://accounts.zoho.in';
const ALLOWED_ZOHO_ACCOUNTS_REGEX =
  /^https:\/\/accounts\.zoho\.(in|com|eu|com\.au|jp|ca|sa)$/i;

let refreshInFlight = null;

const logZohoOAuth = async ({
  entityType = 'oauth',
  status = 'success',
  message = '',
  details = null,
  performedBy = null,
}) => {
  try {
    await ZohoSyncLog.create({
      direction: 'oauth',
      entityType,
      status,
      message,
      details,
      performedBy,
    });
  } catch (err) {
    console.warn('[ZOHO][LOG] Failed to write sync log:', err.message);
  }
};

export const normalizeAccountsUrl = (rawUrl) => {
  const clean = String(rawUrl || env.zohoAccountsUrl || DEFAULT_ACCOUNTS_URL)
    .trim()
    .replace(/\/+$/, '');
  if (ALLOWED_ZOHO_ACCOUNTS_REGEX.test(clean)) {
    return clean;
  }
  return env.zohoAccountsUrl || DEFAULT_ACCOUNTS_URL;
};

export const extractDataCenter = (accountsUrl) => {
  const match = String(accountsUrl || '').match(/accounts\.zoho\.([a-z.]+)$/i);
  return match ? match[1].toLowerCase() : 'in';
};

export const parseScopes = (rawScopes) =>
  String(
    rawScopes || env.zohoScopes || 'ZohoPOSAPI.FullAccess.all,ZohoPOS.organizations.READ'
  )
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);

export const resolveZohoRedirectUri = (req = null) => {
  if (env.zohoRedirectUri) {
    return env.zohoRedirectUri;
  }
  if (req) {
    const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
    const proto = forwardedProto || req.protocol || 'http';
    const host = req.get('x-forwarded-host') || req.get('host') || `localhost:${env.port}`;
    return `${proto}://${host}/api/zoho/auth/callback`;
  }
  return `http://localhost:${env.port}/api/zoho/auth/callback`;
};

export const resolveAllowedReturnUrl = (rawReturnUrl) => {
  const fallback = `${env.ownerPortalUrl}/owner/zoho`;
  if (!rawReturnUrl) return fallback;

  try {
    const parsed = new URL(rawReturnUrl);
    const allowedOrigins = new Set(
      [env.ownerPortalUrl, ...env.clientUrls]
        .filter(Boolean)
        .map((origin) => {
          try {
            return new URL(origin).origin;
          } catch {
            return '';
          }
        })
        .filter(Boolean)
    );

    if (allowedOrigins.has(parsed.origin) && parsed.pathname.startsWith('/owner')) {
      return `${parsed.origin}${parsed.pathname}`;
    }
  } catch {
    return fallback;
  }

  return fallback;
};

export const getOAuthConfigSummary = (req = null) => {
  const accountsUrl = normalizeAccountsUrl(env.zohoAccountsUrl);
  const scopes = parseScopes(env.zohoScopes);
  const clientConfigured = Boolean(env.zohoClientId && env.zohoClientSecret);
  const redirectUri = resolveZohoRedirectUri(req);

  return {
    configured: clientConfigured,
    hasClientId: Boolean(env.zohoClientId),
    hasClientSecret: Boolean(env.zohoClientSecret),
    dataCenter: extractDataCenter(accountsUrl),
    accountsUrl,
    configuredApiBaseUrl: env.zohoApiBaseUrl || '',
    redirectUri,
    scopes,
  };
};

const assertOAuthConfigured = () => {
  const missing = [];
  if (!env.zohoClientId) missing.push('ZOHO_CLIENT_ID');
  if (!env.zohoClientSecret) missing.push('ZOHO_CLIENT_SECRET');
  if (missing.length > 0) {
    throw new ApiError(
      400,
      `Zoho POS OAuth is not configured on the backend server. Set ${missing.join(' and ')} in backend environment variables first.`
    );
  }
};

export const getOrCreateConnectionDoc = async () => {
  return ZohoConnection.findOneAndUpdate(
    { key: 'global' },
    {
      $setOnInsert: {
        key: 'global',
        status: 'disconnected',
        dataCenter: extractDataCenter(env.zohoAccountsUrl),
        accountsUrl: normalizeAccountsUrl(env.zohoAccountsUrl),
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
};

export const buildCandidateApiBases = ({ configuredApiBase = '', apiDomain = '', dataCenter = 'in' } = {}) => {
  const list = [];
  const push = (val) => {
    const clean = String(val || '').trim().replace(/\/+$/, '');
    if (clean && !list.includes(clean)) {
      list.push(clean);
    }
  };

  push(configuredApiBase);
  push(env.zohoApiBaseUrl);

  const cleanDomain = String(apiDomain || '').trim().replace(/\/+$/, '');
  const dc = String(dataCenter || 'in').trim().toLowerCase();

  if (dc === 'in') {
    if (cleanDomain) {
      push(`${cleanDomain}/pos/v1`);
    }
    push('https://www.zohoapis.in/pos/v1');
    push('https://api.zakya.in/v1');
    if (cleanDomain) {
      push(`${cleanDomain}/v1`);
      push(`${cleanDomain}/inventory/v1`);
    }
    push('https://www.zohoapis.in/inventory/v1');
  } else {
    if (cleanDomain) {
      push(`${cleanDomain}/pos/v1`);
      push(`${cleanDomain}/v1`);
      push(`${cleanDomain}/inventory/v1`);
    }
    push(`https://api.zakya.${dc}/v1`);
    push(`https://www.zohoapis.${dc}/pos/v1`);
  }

  return list;
};

const parseZohoResponse = async (res) => {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
};

/**
 * Discover Zoho POS organizations and identify the working API base URL for this shop account.
 */
export const discoverZohoOrganizations = async ({
  accessToken,
  apiDomain = '',
  dataCenter = 'in',
  preferredApiBase = '',
}) => {
  const candidates = buildCandidateApiBases({
    configuredApiBase: preferredApiBase,
    apiDomain,
    dataCenter,
  });

  const errors = [];

  for (const baseUrl of candidates) {
    try {
      const res = await fetch(`${baseUrl}/organizations`, {
        method: 'GET',
        headers: {
          Authorization: `Zoho-oauthtoken ${accessToken}`,
          'Content-Type': 'application/json',
        },
      });
      const payload = await parseZohoResponse(res);

      if (res.ok && (Array.isArray(payload?.organizations) || payload?.code === 0)) {
        const orgs = (payload.organizations || [])
          .filter((o) => o && o.organization_id)
          .map((o) => ({
            organizationId: String(o.organization_id),
            name: String(o.name || '').trim(),
            email: String(o.email || '').trim(),
            currencyCode: String(o.currency_code || 'INR').trim(),
            timeZone: String(o.time_zone || 'Asia/Kolkata').trim(),
            isDefaultOrg: Boolean(o.is_default_org),
          }));

        return {
          apiBaseUrl: baseUrl,
          organizations: orgs,
        };
      }

      errors.push(`${baseUrl} -> HTTP ${res.status} (${payload?.message || payload?.error || 'no organizations array'})`);
    } catch (err) {
      errors.push(`${baseUrl} -> ${err.message}`);
    }
  }

  // Diagnostic fallback: check whether /items works even if /organizations lacked scope
  for (const baseUrl of candidates.slice(0, 2)) {
    try {
      const itemsRes = await fetch(`${baseUrl}/items?per_page=1`, {
        method: 'GET',
        headers: {
          Authorization: `Zoho-oauthtoken ${accessToken}`,
          'Content-Type': 'application/json',
        },
      });
      const itemsPayload = await parseZohoResponse(itemsRes);
      errors.push(
        `[probe ${baseUrl}/items -> HTTP ${itemsRes.status}: ${itemsPayload?.message || (Array.isArray(itemsPayload?.items) ? `${itemsPayload.items.length} item(s) accessible` : 'unknown')}]`
      );
    } catch {
      // Ignore secondary probe error
    }
  }

  throw new ApiError(
    502,
    `Connected to Zoho OAuth, but could not verify Zoho POS organizations. Checked: ${errors.join(' | ')}`
  );
};

/**
 * Generate an official Zoho India OAuth 2.0 authorization URL with CSRF state persisted in MongoDB.
 */
export const createZohoAuthorizationUrl = async (actingUser, { returnUrl } = {}, req = null) => {
  assertOAuthConfigured();

  const accountsUrl = normalizeAccountsUrl(env.zohoAccountsUrl);
  const redirectUri = resolveZohoRedirectUri(req);
  const safeReturnUrl = resolveAllowedReturnUrl(returnUrl);
  const scopes = parseScopes(env.zohoScopes);
  const state = crypto.randomBytes(24).toString('hex');

  await ZohoOAuthState.create({
    state,
    initiatedBy: actingUser._id,
    redirectUri,
    returnUrl: safeReturnUrl,
    accountsUrl,
  });

  const query = new URLSearchParams({
    scope: scopes.join(','),
    client_id: env.zohoClientId,
    response_type: 'code',
    access_type: 'offline',
    prompt: 'consent',
    redirect_uri: redirectUri,
    state,
  });

  const authorizationUrl = `${accountsUrl}/oauth/v2/auth?${query.toString()}`;

  await logZohoOAuth({
    entityType: 'oauth',
    status: 'success',
    message: 'Generated Zoho POS OAuth authorization URL',
    details: {
      accountsUrl,
      dataCenter: extractDataCenter(accountsUrl),
      scopes,
      redirectUri,
    },
    performedBy: actingUser._id,
  });

  return {
    authorizationUrl,
    state,
    redirectUri,
    accountsUrl,
    dataCenter: extractDataCenter(accountsUrl),
    scopes,
  };
};

/**
 * Exchange Zoho OAuth authorization code for access + refresh tokens, encrypt them at rest,
 * and verify the shop's Zoho POS organization.
 */
export const handleZohoOAuthCallback = async ({
  code,
  state,
  error,
  accountsServer,
  location,
}) => {
  const cleanState = String(state || '').trim();
  if (!cleanState) {
    throw new ApiError(400, 'Missing OAuth state parameter in Zoho callback.');
  }

  const stateRecord = await ZohoOAuthState.findOneAndDelete({ state: cleanState });
  if (!stateRecord) {
    throw new ApiError(
      400,
      'Zoho OAuth session expired or already used. Please click Connect Zoho POS again.'
    );
  }

  const returnUrl = resolveAllowedReturnUrl(stateRecord.returnUrl);

  if (error) {
    await logZohoOAuth({
      entityType: 'oauth',
      status: 'failed',
      message: `Zoho authorization denied or failed: ${error}`,
      details: { error, location },
      performedBy: stateRecord.initiatedBy,
    });
    return {
      ok: false,
      returnUrl,
      message: `Zoho authorization declined (${error}).`,
    };
  }

  if (!code) {
    return {
      ok: false,
      returnUrl,
      message: 'Zoho did not return an authorization code.',
    };
  }

  assertOAuthConfigured();

  const accountsUrl = normalizeAccountsUrl(accountsServer || stateRecord.accountsUrl);
  const dataCenter = extractDataCenter(accountsUrl);

  const formBody = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: env.zohoClientId,
    client_secret: env.zohoClientSecret,
    redirect_uri: stateRecord.redirectUri,
    code: String(code).trim(),
  });

  const tokenRes = await fetch(`${accountsUrl}/oauth/v2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: formBody.toString(),
  });
  const tokenPayload = await parseZohoResponse(tokenRes);

  if (!tokenRes.ok || tokenPayload.error || !tokenPayload.access_token) {
    const errMsg =
      tokenPayload.error || tokenPayload.message || `Zoho token exchange failed (HTTP ${tokenRes.status})`;
    await logZohoOAuth({
      entityType: 'oauth',
      status: 'failed',
      message: errMsg,
      details: { status: tokenRes.status, dataCenter },
      performedBy: stateRecord.initiatedBy,
    });
    return {
      ok: false,
      returnUrl,
      message: errMsg,
    };
  }

  const expiresInSec = Math.max(300, Number(tokenPayload.expires_in || 3600));
  const tokenExpiresAt = new Date(Date.now() + (expiresInSec - 60) * 1000);
  const existingDoc = await ZohoConnection.findOne({ key: 'global' }).select(
    '+refreshTokenEncrypted'
  );

  const encryptedAccess = encryptZohoToken(tokenPayload.access_token);
  const encryptedRefresh = tokenPayload.refresh_token
    ? encryptZohoToken(tokenPayload.refresh_token)
    : existingDoc?.refreshTokenEncrypted || '';

  const scopes = tokenPayload.scope
    ? parseScopes(tokenPayload.scope)
    : parseScopes(env.zohoScopes);

  const updateFields = {
    status: 'connected',
    dataCenter,
    accountsUrl,
    apiDomain: String(tokenPayload.api_domain || '').trim().replace(/\/+$/, ''),
    scopes,
    accessTokenEncrypted: encryptedAccess,
    refreshTokenEncrypted: encryptedRefresh,
    tokenExpiresAt,
    connectedBy: stateRecord.initiatedBy,
    connectedAt: new Date(),
    disconnectedAt: null,
    lastTokenRefreshAt: new Date(),
    lastError: '',
  };

  let orgNotice = '';
  try {
    const discovered = await discoverZohoOrganizations({
      accessToken: tokenPayload.access_token,
      apiDomain: updateFields.apiDomain,
      dataCenter,
      preferredApiBase: existingDoc?.apiBaseUrl || env.zohoApiBaseUrl,
    });

    updateFields.apiBaseUrl = discovered.apiBaseUrl;
    updateFields.organizations = discovered.organizations;
    updateFields.lastVerifiedAt = new Date();

    const preferredOrg =
      discovered.organizations.find((o) => o.organizationId === existingDoc?.organizationId) ||
      discovered.organizations.find((o) => o.isDefaultOrg) ||
      discovered.organizations[0];

    if (preferredOrg) {
      updateFields.organizationId = preferredOrg.organizationId;
      updateFields.organizationName = preferredOrg.name;
      updateFields.currencyCode = preferredOrg.currencyCode;
      updateFields.timeZone = preferredOrg.timeZone;
    } else {
      orgNotice = ' Connected, but no Zoho POS organizations were returned for this account.';
    }
  } catch (orgErr) {
    // Preserve valid OAuth tokens even if org endpoint discovery needs ZOHO_API_BASE_URL confirmation
    updateFields.status = 'error';
    updateFields.lastError = orgErr.message;
    orgNotice = ` (${orgErr.message})`;
  }

  await ZohoConnection.findOneAndUpdate(
    { key: 'global' },
    { $set: updateFields },
    { upsert: true, new: true }
  );

  await logZohoOAuth({
    entityType: 'oauth',
    status: updateFields.status === 'connected' ? 'success' : 'failed',
    message:
      updateFields.status === 'connected'
        ? `Connected Zoho POS (${updateFields.organizationName || updateFields.organizationId || dataCenter.toUpperCase()})`
        : `OAuth tokens saved, but organization verification failed: ${updateFields.lastError}`,
    details: {
      dataCenter,
      apiDomain: updateFields.apiDomain,
      apiBaseUrl: updateFields.apiBaseUrl,
      organizationId: updateFields.organizationId,
      organizationCount: updateFields.organizations?.length || 0,
    },
    performedBy: stateRecord.initiatedBy,
  });

  return {
    ok: updateFields.status === 'connected',
    returnUrl,
    message:
      updateFields.status === 'connected'
        ? `Zoho POS connected${updateFields.organizationName ? ` (${updateFields.organizationName})` : ''}!`
        : `Tokens obtained, verification needs attention${orgNotice}`,
  };
};

/**
 * Refresh the stored Zoho access token using the encrypted refresh token.
 */
export const refreshZohoAccessToken = async (performedBy = null) => {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    assertOAuthConfigured();

    const doc = await ZohoConnection.findOne({ key: 'global' }).select(
      '+accessTokenEncrypted +refreshTokenEncrypted'
    );
    if (!doc || doc.status === 'disconnected' || !doc.refreshTokenEncrypted) {
      throw new ApiError(
        400,
        'Zoho POS is not connected or has no refresh token. Connect your Zoho POS account first.'
      );
    }

    const refreshToken = decryptZohoToken(doc.refreshTokenEncrypted);
    const accountsUrl = normalizeAccountsUrl(doc.accountsUrl);

    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: env.zohoClientId,
      client_secret: env.zohoClientSecret,
      refresh_token: refreshToken,
    });

    const res = await fetch(`${accountsUrl}/oauth/v2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const payload = await parseZohoResponse(res);

    if (!res.ok || payload.error || !payload.access_token) {
      const errMsg =
        payload.error || payload.message || `Token refresh failed (HTTP ${res.status})`;
      doc.status = 'error';
      doc.lastError = errMsg;
      await doc.save();

      await logZohoOAuth({
        entityType: 'oauth',
        status: 'failed',
        message: `Zoho token refresh failed: ${errMsg}`,
        performedBy,
      });

      throw new ApiError(401, `Zoho OAuth token refresh failed: ${errMsg}`);
    }

    const expiresInSec = Math.max(300, Number(payload.expires_in || 3600));
    doc.accessTokenEncrypted = encryptZohoToken(payload.access_token);
    doc.tokenExpiresAt = new Date(Date.now() + (expiresInSec - 60) * 1000);
    doc.lastTokenRefreshAt = new Date();
    if (payload.api_domain) {
      doc.apiDomain = String(payload.api_domain).trim().replace(/\/+$/, '');
    }
    if (doc.status !== 'connected' && doc.organizationId) {
      doc.status = 'connected';
    }
    doc.lastError = '';
    await doc.save();

    await logZohoOAuth({
      entityType: 'oauth',
      status: 'success',
      message: 'Refreshed Zoho OAuth access token',
      details: { expiresInSec, dataCenter: doc.dataCenter },
      performedBy,
    });

    return {
      accessToken: payload.access_token,
      connection: doc,
    };
  })();

  try {
    return await refreshInFlight;
  } finally {
    refreshInFlight = null;
  }
};

/**
 * Return a decrypted valid Zoho access token, automatically refreshing if expired.
 */
export const getValidZohoAccessToken = async ({ forceRefresh = false } = {}) => {
  if (forceRefresh) {
    return refreshZohoAccessToken();
  }

  const doc = await ZohoConnection.findOne({ key: 'global' }).select(
    '+accessTokenEncrypted +refreshTokenEncrypted'
  );
  if (!doc || doc.status === 'disconnected') {
    throw new ApiError(400, 'Zoho POS is not connected.');
  }

  const notExpired =
    doc.accessTokenEncrypted &&
    doc.tokenExpiresAt &&
    new Date(doc.tokenExpiresAt).getTime() > Date.now();

  if (notExpired) {
    return {
      accessToken: decryptZohoToken(doc.accessTokenEncrypted),
      connection: doc,
    };
  }

  return refreshZohoAccessToken();
};

/**
 * Authenticated request helper for Zoho POS REST API calls with automatic single retry after token refresh.
 */
export const zohoApiRequest = async ({
  method = 'GET',
  path,
  params = {},
  data = null,
  requireOrganization = true,
}) => {
  let { accessToken, connection } = await getValidZohoAccessToken();

  const baseUrl = connection.apiBaseUrl || env.zohoApiBaseUrl;
  if (!baseUrl) {
    throw new ApiError(
      400,
      'Zoho POS API base URL is not verified yet. Run organization verification first.'
    );
  }
  if (requireOrganization && !connection.organizationId) {
    throw new ApiError(400, 'No active Zoho POS organization selected.');
  }

  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const buildUrl = () => {
    const url = new URL(`${baseUrl.replace(/\/+$/, '')}${cleanPath}`);
    if (requireOrganization && connection.organizationId) {
      url.searchParams.set('organization_id', connection.organizationId);
    }
    for (const [k, v] of Object.entries(params || {})) {
      if (v !== undefined && v !== null && v !== '') {
        url.searchParams.set(k, String(v));
      }
    }
    return url.toString();
  };

  const execute = async (token) => {
    const res = await fetch(buildUrl(), {
      method,
      headers: {
        Authorization: `Zoho-oauthtoken ${token}`,
        'Content-Type': 'application/json',
      },
      ...(data !== null && method !== 'GET' ? { body: JSON.stringify(data) } : {}),
    });
    const payload = await parseZohoResponse(res);
    return { res, payload };
  };

  let { res, payload } = await execute(accessToken);

  if (res.status === 401 || payload?.code === 57) {
    const refreshed = await getValidZohoAccessToken({ forceRefresh: true });
    accessToken = refreshed.accessToken;
    connection = refreshed.connection;
    ({ res, payload } = await execute(accessToken));
  }

  if (!res.ok || (payload?.code !== undefined && Number(payload.code) !== 0)) {
    throw new ApiError(
      res.status >= 400 ? res.status : 502,
      payload?.message || payload?.error || `Zoho POS API error (HTTP ${res.status})`
    );
  }

  return payload;
};

/**
 * Probe POS /items endpoint when /organizations lacks scope (e.g. ZohoPOSAPI.FullAccess.all only).
 */
export const discoverWorkingPosApiBase = async ({
  accessToken,
  apiDomain = '',
  dataCenter = 'in',
  preferredApiBase = '',
  organizationId = '',
}) => {
  const candidates = buildCandidateApiBases({
    configuredApiBase: preferredApiBase,
    apiDomain,
    dataCenter,
  });
  const errors = [];

  for (const baseUrl of candidates) {
    try {
      const url = new URL(`${baseUrl}/items`);
      url.searchParams.set('per_page', '1');
      if (organizationId) {
        url.searchParams.set('organization_id', organizationId);
      }

      const res = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          Authorization: `Zoho-oauthtoken ${accessToken}`,
          'Content-Type': 'application/json',
        },
      });
      const payload = await parseZohoResponse(res);
      if (res.ok && (payload?.code === 0 || Array.isArray(payload?.items))) {
        return { apiBaseUrl: baseUrl, payload };
      }
      errors.push(`${baseUrl}/items -> HTTP ${res.status} (${payload?.message || payload?.error || 'error'})`);
    } catch (err) {
      errors.push(`${baseUrl}/items -> ${err.message}`);
    }
  }

  throw new ApiError(502, `Could not reach Zoho POS /items endpoint. Checked: ${errors.join(' | ')}`);
};

/**
 * Verify live Zoho POS organizations (or /items API with stored/env organizationId) using current/refreshed OAuth tokens.
 */
export const verifyZohoConnection = async (actingUser = null) => {
  const { accessToken, connection } = await getValidZohoAccessToken();

  try {
    const discovered = await discoverZohoOrganizations({
      accessToken,
      apiDomain: connection.apiDomain,
      dataCenter: connection.dataCenter,
      preferredApiBase: connection.apiBaseUrl || env.zohoApiBaseUrl,
    });

    connection.apiBaseUrl = discovered.apiBaseUrl;
    connection.organizations = discovered.organizations;
    connection.lastVerifiedAt = new Date();
    connection.status = 'connected';
    connection.lastError = '';

    const matchedOrg =
      discovered.organizations.find((o) => o.organizationId === connection.organizationId) ||
      discovered.organizations.find((o) => o.organizationId === env.zohoOrganizationId) ||
      discovered.organizations.find((o) => o.isDefaultOrg) ||
      discovered.organizations[0];

    if (matchedOrg) {
      connection.organizationId = matchedOrg.organizationId;
      connection.organizationName = matchedOrg.name;
      connection.currencyCode = matchedOrg.currencyCode;
      connection.timeZone = matchedOrg.timeZone;
    }

    await connection.save();

    await logZohoOAuth({
      entityType: 'organization',
      status: 'success',
      message: `Verified Zoho POS connection (${connection.organizationName || connection.organizationId || 'no org'})`,
      details: {
        apiBaseUrl: connection.apiBaseUrl,
        organizationCount: discovered.organizations.length,
      },
      performedBy: actingUser?._id || null,
    });

    return connection.toJSON();
  } catch (orgErr) {
    // Fallback: ZohoPOSAPI.FullAccess.all already grants /items /salesorders /invoices on zohoapis.in/pos/v1
    const targetOrgId = connection.organizationId || env.zohoOrganizationId || '';
    const probe = await discoverWorkingPosApiBase({
      accessToken,
      apiDomain: connection.apiDomain,
      dataCenter: connection.dataCenter,
      preferredApiBase: connection.apiBaseUrl || env.zohoApiBaseUrl,
      organizationId: targetOrgId,
    }).catch(() => null);

    if (!probe) {
      connection.status = 'error';
      connection.lastError = orgErr.message;
      await connection.save();
      throw orgErr;
    }

    connection.apiBaseUrl = probe.apiBaseUrl;
    if (targetOrgId) {
      connection.organizationId = targetOrgId;
      connection.organizationName = connection.organizationName || `Org ${targetOrgId}`;
      connection.status = 'connected';
      connection.lastVerifiedAt = new Date();
      connection.lastError = '';
      await connection.save();

      await logZohoOAuth({
        entityType: 'organization',
        status: 'success',
        message: `Verified Zoho POS API (${probe.apiBaseUrl}) for Organization ${targetOrgId}`,
        details: { apiBaseUrl: probe.apiBaseUrl, organizationId: targetOrgId },
        performedBy: actingUser?._id || null,
      });

      return connection.toJSON();
    }

    const msg = `Zoho POS API verified at ${probe.apiBaseUrl}, but Organization ID is not set yet. Enter your Zoho Organization ID below (found in Zoho POS Settings / URL) or Reconnect later with ZohoPOS.organizations.READ.`;
    connection.status = 'error';
    connection.lastError = msg;
    await connection.save();
    throw new ApiError(400, msg);
  }
};

/**
 * Switch or verify a manual Zoho POS organization ID on an existing connection.
 */
export const selectZohoOrganization = async (organizationId, actingUser = null) => {
  const cleanOrgId = String(organizationId || '').trim();
  if (!cleanOrgId) {
    throw new ApiError(400, 'Organization ID is required.');
  }

  const { accessToken, connection: doc } = await getValidZohoAccessToken();

  const matched = (doc.organizations || []).find((o) => o.organizationId === cleanOrgId);
  if (matched) {
    doc.organizationId = matched.organizationId;
    doc.organizationName = matched.name;
    doc.currencyCode = matched.currencyCode;
    doc.timeZone = matched.timeZone;
    doc.status = 'connected';
    doc.lastVerifiedAt = new Date();
    doc.lastError = '';
    await doc.save();

    await logZohoOAuth({
      entityType: 'organization',
      status: 'success',
      message: `Selected Zoho organization: ${matched.name} (${matched.organizationId})`,
      performedBy: actingUser?._id || null,
    });

    return doc.toJSON();
  }

  // Verify the manually entered Organization ID live against Zoho POS /items
  const verified = await discoverWorkingPosApiBase({
    accessToken,
    apiDomain: doc.apiDomain,
    dataCenter: doc.dataCenter,
    preferredApiBase: doc.apiBaseUrl || env.zohoApiBaseUrl,
    organizationId: cleanOrgId,
  });

  const previousOrgId = doc.organizationId;
  doc.apiBaseUrl = verified.apiBaseUrl;
  doc.organizationId = cleanOrgId;
  doc.organizationName =
    doc.organizationName && previousOrgId === cleanOrgId
      ? doc.organizationName
      : `Zoho POS Shop (${cleanOrgId})`;
  doc.status = 'connected';
  doc.lastVerifiedAt = new Date();
  doc.lastError = '';
  await doc.save();

  await logZohoOAuth({
    entityType: 'organization',
    status: 'success',
    message: `Verified Zoho POS Organization ID ${cleanOrgId} via ${verified.apiBaseUrl}`,
    details: { apiBaseUrl: verified.apiBaseUrl, organizationId: cleanOrgId },
    performedBy: actingUser?._id || null,
  });

  return doc.toJSON();
};

/**
 * Revoke stored Zoho OAuth refresh/access tokens and mark connection disconnected.
 */
export const disconnectZohoConnection = async (actingUser = null) => {
  const doc = await ZohoConnection.findOne({ key: 'global' }).select(
    '+accessTokenEncrypted +refreshTokenEncrypted'
  );
  if (!doc) {
    return getOrCreateConnectionDoc();
  }

  const accountsUrl = normalizeAccountsUrl(doc.accountsUrl);
  let revokeNotice = '';

  const tokenToRevoke = doc.refreshTokenEncrypted
    ? decryptZohoToken(doc.refreshTokenEncrypted)
    : doc.accessTokenEncrypted
      ? decryptZohoToken(doc.accessTokenEncrypted)
      : '';

  if (tokenToRevoke) {
    try {
      const body = new URLSearchParams({ token: tokenToRevoke });
      const res = await fetch(`${accountsUrl}/oauth/v2/token/revoke`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      });
      if (!res.ok) {
        revokeNotice = `Zoho revoke returned HTTP ${res.status}; local tokens cleared.`;
      }
    } catch (err) {
      revokeNotice = `Remote revoke failed (${err.message}); local tokens cleared.`;
    }
  }

  doc.status = 'disconnected';
  doc.accessTokenEncrypted = '';
  doc.refreshTokenEncrypted = '';
  doc.tokenExpiresAt = null;
  doc.disconnectedAt = new Date();
  doc.lastError = '';
  await doc.save();

  await logZohoOAuth({
    entityType: 'oauth',
    status: 'success',
    message: revokeNotice || 'Disconnected Zoho POS and revoked stored tokens.',
    performedBy: actingUser?._id || null,
  });

  return doc.toJSON();
};

/**
 * Retrieve connection overview and recent OAuth/sync logs (never exposes tokens/secrets).
 */
export const getZohoStatusOverview = async (req = null) => {
  const [connectionDoc, logs] = await Promise.all([
    getOrCreateConnectionDoc(),
    ZohoSyncLog.find({})
      .populate('performedBy', 'name email')
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
  ]);

  const rawTokenDoc = await ZohoConnection.findOne({ key: 'global' })
    .select('+refreshTokenEncrypted +accessTokenEncrypted')
    .lean();

  return {
    oauthConfig: getOAuthConfigSummary(req),
    connection: {
      ...connectionDoc.toJSON(),
      hasRefreshToken: Boolean(rawTokenDoc?.refreshTokenEncrypted),
      hasAccessToken: Boolean(rawTokenDoc?.accessTokenEncrypted),
    },
    logs,
  };
};

/**
 * Clear historical Zoho auth/verification logs cleanly.
 */
export const clearZohoSyncLogs = async (actingUser = null) => {
  const result = await ZohoSyncLog.deleteMany({});
  const connectionDoc = await getOrCreateConnectionDoc();

  if (connectionDoc.status === 'connected') {
    await logZohoOAuth({
      entityType: 'organization',
      status: 'success',
      message: `Logs cleared — Zoho POS active (${connectionDoc.organizationName || connectionDoc.organizationId})`,
      performedBy: actingUser?._id || null,
    });
  }

  return { deletedCount: result.deletedCount || 0 };
};
