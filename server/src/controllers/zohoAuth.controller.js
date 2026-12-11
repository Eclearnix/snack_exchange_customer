import * as zohoAuthService from '../services/zohoAuth.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * GET /api/zoho/status
 */
export const getZohoStatus = async (req, res, next) => {
  try {
    const data = await zohoAuthService.getZohoStatusOverview(req);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Zoho POS connection status retrieved',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/zoho/auth/url
 */
export const createAuthUrl = async (req, res, next) => {
  try {
    const data = await zohoAuthService.createZohoAuthorizationUrl(
      req.user,
      { returnUrl: req.body?.returnUrl },
      req
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Zoho POS authorization URL generated',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/zoho/auth/callback
 */
export const oauthCallback = async (req, res) => {
  try {
    const result = await zohoAuthService.handleZohoOAuthCallback({
      code: req.query.code,
      state: req.query.state,
      error: req.query.error,
      accountsServer: req.query['accounts-server'],
      location: req.query.location,
    });

    const redirectUrl = new URL(result.returnUrl);
    redirectUrl.searchParams.set('zoho', result.ok ? 'connected' : 'error');
    if (result.message) {
      redirectUrl.searchParams.set('message', result.message);
    }
    return res.redirect(302, redirectUrl.toString());
  } catch (error) {
    const fallbackUrl = new URL(zohoAuthService.resolveAllowedReturnUrl());
    fallbackUrl.searchParams.set('zoho', 'error');
    fallbackUrl.searchParams.set('message', error.message || 'Zoho OAuth callback failed.');
    return res.redirect(302, fallbackUrl.toString());
  }
};

/**
 * POST /api/zoho/auth/refresh
 */
export const refreshToken = async (req, res, next) => {
  try {
    const { connection } = await zohoAuthService.refreshZohoAccessToken(req.user._id);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Zoho OAuth access token refreshed',
      data: {
        connection: connection.toJSON(),
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/zoho/auth/verify
 */
export const verifyConnection = async (req, res, next) => {
  try {
    const connection = await zohoAuthService.verifyZohoConnection(req.user);
    return sendSuccess(res, {
      statusCode: 200,
      message: `Verified Zoho POS organization (${connection.organizationName || connection.organizationId})`,
      data: { connection },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PATCH /api/zoho/organization
 */
export const selectOrganization = async (req, res, next) => {
  try {
    const connection = await zohoAuthService.selectZohoOrganization(
      req.body.organizationId,
      req.user
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: `Active Zoho organization updated to ${connection.organizationName}`,
      data: { connection },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/zoho/auth/disconnect
 */
export const disconnectZoho = async (req, res, next) => {
  try {
    const connection = await zohoAuthService.disconnectZohoConnection(req.user);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Zoho POS disconnected successfully',
      data: { connection },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * DELETE /api/zoho/logs
 */
export const clearLogs = async (req, res, next) => {
  try {
    const result = await zohoAuthService.clearZohoSyncLogs(req.user);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Zoho verification logs cleared',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};
