'use strict';

const { getEnv } = require('../config/env');

/**
 * Middleware to protect API routes with a static API Key.
 * Requires `Authorization: Bearer <API_SECRET_KEY>` header.
 */
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  const env = getEnv();

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      error: 'Missing or malformed Authorization header. Expected Bearer token.',
    });
  }

  const token = authHeader.split(' ')[1];

  if (token !== env.API_SECRET_KEY) {
    return res.status(403).json({
      success: false,
      error: 'Invalid API Key',
    });
  }

  next();
}

module.exports = requireAuth;
