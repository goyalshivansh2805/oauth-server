import crypto from 'crypto';
import { prisma } from '../lib/prisma.js';
import { PKCEService } from '../services/pkce.js';
import { JWTService } from '../services/jwt.js';
import { verify } from '@node-rs/bcrypt';
import { OAuthError } from '../middleware/error.js';
import { nanoid } from 'nanoid';
import { appConfig } from '../config/index.js';

export class TokenController {
  constructor() {
    this.pkceService = new PKCEService();
    this.jwtService = new JWTService();
  }

  async token(req, res, next) {
    try {
      const body = req.validatedBody;
      
      switch (body.grant_type) {
        case 'authorization_code':
          return await this.handleAuthorizationCodeGrant(body, req, res);
        case 'refresh_token':
          return await this.handleRefreshTokenGrant(body, req, res);
        case 'client_credentials':
          return await this.handleClientCredentialsGrant(body, req, res);
        default:
          throw new OAuthError('unsupported_grant_type');
      }
    } catch (error) {
      next(error);
    }
  }

  async handleAuthorizationCodeGrant(body, req, res) {
    const startTime = Date.now();
    
    try {
      const authCode = await this.findAndValidateAuthCode(body.code);
      
      await this.validatePKCE(body.code_verifier, authCode.codeChallenge);
      
      this.validateClientAndRedirectUri(body, authCode);
      
      await this.authenticateClient(body, authCode.client);
      
      await this.markAuthCodeAsUsed(authCode.id);
      
      const tokens = await this.generateTokenPair({
        clientId: authCode.client.id,
        userId: authCode.user.id,
        scopes: authCode.scopes,
      });
      
      await this.logTokenEvent('token_issued', 'authorization_code_grant', 
        authCode.client.id, authCode.user.id, req, {
          scopes: authCode.scopes,
          duration: Date.now() - startTime,
        });
      
      console.log(`✅ Access token issued for user: ${authCode.user.email}`);
      
      return res.json({
        access_token: tokens.accessToken,
        refresh_token: tokens.refreshToken,
        token_type: 'Bearer',
        expires_in: tokens.expiresIn,
        scope: authCode.scopes.join(' '),
      });
      
    } catch (error) {
      if (!(error instanceof OAuthError)) {
        await this.logTokenEvent('token_exchange_error', 'server_error', 
          body.client_id, null, req);
      }
      throw error;
    }
  }

  async handleRefreshTokenGrant(body, req, res) {
    try {
      const refreshToken = await this.findAndValidateRefreshToken(body.refresh_token);
      
      this.validateRefreshTokenClient(body.client_id, refreshToken);
      
      await this.authenticateConfidentialClient(body, refreshToken.client);
      
      const scopes = await this.validateRefreshScopes(body.scope, refreshToken);
      
      await this.revokeRefreshToken(refreshToken.id);
      
      const tokens = await this.generateTokenPair({
        clientId: refreshToken.client.id,
        userId: refreshToken.userId, // Might be null for client credentials
        scopes,
        familyId: refreshToken.familyId, // Maintain token family for rotation
      });
      
      await this.logTokenEvent('token_refreshed', 'refresh_token_grant', 
        refreshToken.client.id, refreshToken.userId, req);
      
      console.log(`✅ Token refreshed for client: ${refreshToken.client.name}`);
      
      return res.json({
        access_token: tokens.accessToken,
        refresh_token: tokens.refreshToken,
        token_type: 'Bearer',
        expires_in: tokens.expiresIn,
        scope: scopes.join(' '),
      });
      
    } catch (error) {
      if (!(error instanceof OAuthError)) {
        await this.logTokenEvent('token_refresh_error', 'server_error', 
          body.client_id, null, req);
      }
      throw error;
    }
  }

  async handleClientCredentialsGrant(body, req, res) {
    try {
      const client = await this.findAndAuthenticateConfidentialClient(body);
      
      this.validateClientCredentialsGrant(client);
      
      await this.verifyClientSecret(body.client_secret, client.clientSecret);
      
      const validScopes = this.validateClientCredentialsScopes(body.scope, client);
      
      const accessToken = await this.jwtService.generateAccessToken({
        clientId: client.id,
        userId: null, // No user for client credentials
        scopes: validScopes,
      });
      
      await this.logTokenEvent('token_issued', 'client_credentials_grant', 
        client.id, null, req, { scopes: validScopes });
      
      console.log(`✅ Client credentials token issued for: ${client.name}`);
      
      return res.json({
        access_token: accessToken,
        token_type: 'Bearer',
        expires_in: appConfig.jwt.accessTokenTtl,
        scope: validScopes.join(' '),
      });
      
    } catch (error) {
      if (!(error instanceof OAuthError)) {
        await this.logTokenEvent('client_credentials_error', 'server_error', 
          body.client_id, null, req);
      }
      throw error;
    }
  }


  async findAndValidateAuthCode(code) {
    const authCode = await prisma.authorizationCode.findUnique({
      where: { code },
      include: { client: true, user: true },
    });
    
    if (!authCode || authCode.usedAt || authCode.expiresAt < new Date()) {
      throw new OAuthError('invalid_grant', 
        'Authorization code is invalid, expired, or already used');
    }

    return authCode;
  }

  async validatePKCE(codeVerifier, codeChallenge) {
    const isPKCEValid = await this.pkceService.verifyChallenge(codeVerifier, codeChallenge);
    
    if (!isPKCEValid) {
      throw new OAuthError('invalid_grant', 'PKCE verification failed');
    }
  }

  validateClientAndRedirectUri(body, authCode) {
    if (authCode.client.clientId !== body.client_id || 
        authCode.redirectUri !== body.redirect_uri) {
      throw new OAuthError('invalid_grant', 'Client ID or redirect URI mismatch');
    }
  }

  async authenticateClient(body, client) {
    if (client.clientType === 'CONFIDENTIAL') {
      if (!body.client_secret || !client.clientSecret) {
        throw new OAuthError('invalid_client', 'Client authentication required');
      }
      
      const isValidSecret = await verify(body.client_secret, client.clientSecret);
      if (!isValidSecret) {
        throw new OAuthError('invalid_client', 'Invalid client credentials');
      }
    }
  }

  async markAuthCodeAsUsed(authCodeId) {
    await prisma.authorizationCode.update({
      where: { id: authCodeId },
      data: { usedAt: new Date() },
    });
  }

  async findAndValidateRefreshToken(tokenValue) {
    const refreshToken = await prisma.refreshToken.findUnique({
      where: { 
        tokenHash: this.hashToken(tokenValue),
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      include: { client: true, user: true },
    });
    
    if (!refreshToken) {
      throw new OAuthError('invalid_grant', 'Refresh token is invalid or expired');
    }

    return refreshToken;
  }

  validateRefreshTokenClient(clientId, refreshToken) {
    if (refreshToken.client.clientId !== clientId) {
      throw new OAuthError('invalid_grant', 'Client ID mismatch');
    }
  }

  async authenticateConfidentialClient(body, client) {
    if (client.clientType === 'CONFIDENTIAL' && body.client_secret) {
      const isValidSecret = await verify(body.client_secret, client.clientSecret);
      if (!isValidSecret) {
        throw new OAuthError('invalid_client', 'Invalid client credentials');
      }
    }
  }

  async validateRefreshScopes(scopeParam, refreshToken) {
    let scopes = refreshToken.user ? 
      await this.getUserScopes(refreshToken.userId, refreshToken.clientId) : 
      refreshToken.client.scopes; // For client credentials
    
    if (scopeParam) {
      const requestedScopes = scopeParam.split(' ');
      scopes = requestedScopes.filter(scope => scopes.includes(scope));
    }

    return scopes;
  }

  async revokeRefreshToken(refreshTokenId) {
    await prisma.refreshToken.update({
      where: { id: refreshTokenId },
      data: { revokedAt: new Date() },
    });
  }

  async findAndAuthenticateConfidentialClient(body) {
    const client = await prisma.client.findUnique({
      where: { 
        clientId: body.client_id,
        isActive: true,
      },
    });
    
    if (!client || client.clientType !== 'CONFIDENTIAL') {
      throw new OAuthError('invalid_client', 'Client not found or not confidential');
    }

    return client;
  }

  validateClientCredentialsGrant(client) {
    if (!client.grantTypes.includes('CLIENT_CREDENTIALS')) {
      throw new OAuthError('unauthorized_client', 
        'Client not authorized for client credentials grant');
    }
  }

  async verifyClientSecret(providedSecret, storedSecret) {
    if (!providedSecret || !storedSecret) {
      throw new OAuthError('invalid_client', 'Client authentication required');
    }
    
    const isValidSecret = await verify(providedSecret, storedSecret);
    if (!isValidSecret) {
      throw new OAuthError('invalid_client', 'Invalid client credentials');
    }
  }

  validateClientCredentialsScopes(scopeParam, client) {
    const requestedScopes = scopeParam ? scopeParam.split(' ') : ['read'];
    const validScopes = requestedScopes.filter(scope => client.scopes.includes(scope));
    
    if (validScopes.length === 0) {
      throw new OAuthError('invalid_scope', 'No valid scopes requested');
    }

    return validScopes;
  }

  async generateTokenPair({ clientId, userId, scopes, familyId }) {
    const accessToken = await this.jwtService.generateAccessToken({
      clientId,
      userId,
      scopes,
    });
    
    let refreshToken = null;
    if (userId) { // Only generate refresh tokens for user-authenticated flows
      const refreshTokenValue = nanoid(64);
      const tokenHash = this.hashToken(refreshTokenValue);
      const family = familyId || nanoid(32);
      
      const refreshTokenRecord = await prisma.refreshToken.create({
        data: {
          tokenHash,
          accessTokenId: null, // We'll update this after creating access token record
          clientId,
          userId,
          familyId: family,
          expiresAt: new Date(Date.now() + appConfig.jwt.refreshTokenTtl * 1000),
        },
      });
      
      refreshToken = refreshTokenValue;
    }
    
    return {
      accessToken,
      refreshToken,
      expiresIn: appConfig.jwt.accessTokenTtl,
    };
  }

  async getUserScopes(userId, clientId) {
    const consent = await prisma.userConsent.findUnique({
      where: { 
        userId_clientId: { userId, clientId },
        revokedAt: null,
      },
    });
    
    return consent ? consent.scopes : ['openid'];
  }

  hashToken(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  async logTokenEvent(action, resource, clientId, userId, req, metadata = {}) {
    try {
      await prisma.auditLog.create({
        data: {
          action,
          resource,
          clientId,
          userId,
          ipAddress: req.ip,
          userAgent: req.get('User-Agent'),
          metadata,
        },
      });
    } catch (error) {
      console.error('Failed to log audit event:', error);
    }
  }

  async introspect(req, res, next) {
    try {
      const body = req.validatedBody;
      
      await this.authenticateIntrospectionClient(body, req);
      
      const tokenInfo = await this.introspectToken(body.token, body.token_type_hint);
      
      await this.logTokenEvent('token_introspected', 'introspection', 
        body.client_id, null, req);
      
      return res.json(tokenInfo);
      
    } catch (error) {
      return res.json({ active: false });
    }
  }

  async revoke(req, res, next) {
    try {
      const body = req.validatedBody;
      
      await this.authenticateRevocationClient(body, req);
      
      const revoked = await this.revokeTokenByValue(body.token, body.token_type_hint);
      
      await this.logTokenEvent('token_revoked', 'revocation',
        body.client_id, null, req, { revoked });
      
      return res.json({ revoked: true });
      
    } catch (error) {
      return res.json({ revoked: true });
    }
  }


  async authenticateIntrospectionClient(body, req) {
    const authHeader = req.get('Authorization');
    
    if (authHeader && authHeader.startsWith('Basic ')) {
      const credentials = Buffer.from(authHeader.slice(6), 'base64').toString().split(':');
      const clientId = credentials[0];
      const clientSecret = credentials[1];
      
      const client = await this.findAndAuthenticateConfidentialClient({
        client_id: clientId,
        client_secret: clientSecret,
      });
      
      req.introspectionClient = client;
    } else if (body.client_id && body.client_secret) {
      const client = await this.findAndAuthenticateConfidentialClient(body);
      req.introspectionClient = client;
    } else {
      throw new OAuthError('invalid_client', 'Client authentication required for introspection');
    }
  }

  async authenticateRevocationClient(body, req) {
    const authHeader = req.get('Authorization');
    
    if (authHeader && authHeader.startsWith('Basic ')) {
      const credentials = Buffer.from(authHeader.slice(6), 'base64').toString().split(':');
      const clientId = credentials[0];
      const clientSecret = credentials[1];
      
      const client = await this.findAndAuthenticateConfidentialClient({
        client_id: clientId,
        client_secret: clientSecret,
      });
      
      req.revocationClient = client;
    } else if (body.client_id && body.client_secret) {
      const client = await this.findAndAuthenticateConfidentialClient(body);
      req.revocationClient = client;
    } else if (body.client_id) {
      const client = await prisma.client.findUnique({
        where: { clientId: body.client_id, isActive: true },
      });
      
      if (!client) {
        throw new OAuthError('invalid_client', 'Client not found');
      }
      
      req.revocationClient = client;
    } else {
      throw new OAuthError('invalid_client', 'Client identification required for revocation');
    }
  }

  async introspectToken(token, tokenTypeHint) {
    try {
      if (!tokenTypeHint || tokenTypeHint === 'access_token') {
        try {
          const tokenInfo = await this.jwtService.verifyAccessToken(token);
          
          let username = null;
          if (tokenInfo.userId) {
            const user = await prisma.user.findUnique({
              where: { id: tokenInfo.userId },
              select: { email: true },
            });
            username = user?.email;
          }
          
          return {
            active: true,
            client_id: tokenInfo.clientId,
            username,
            scope: tokenInfo.scopes.join(' '),
            exp: Math.floor(Date.now() / 1000) + appConfig.jwt.accessTokenTtl,
            iat: Math.floor(Date.now() / 1000) - 60, // Approximate
            sub: tokenInfo.userId,
            aud: appConfig.jwt.audience,
            iss: appConfig.jwt.issuer,
            jti: tokenInfo.jti,
          };
        } catch (error) {
        }
      }
      
      if (!tokenTypeHint || tokenTypeHint === 'refresh_token') {
        const refreshToken = await this.findAndValidateRefreshToken(token);
        
        if (refreshToken) {
          let username = null;
          if (refreshToken.userId) {
            const user = await prisma.user.findUnique({
              where: { id: refreshToken.userId },
              select: { email: true },
            });
            username = user?.email;
          }
          
          return {
            active: true,
            client_id: refreshToken.client.clientId,
            username,
            token_type: 'refresh_token',
            exp: Math.floor(refreshToken.expiresAt.getTime() / 1000),
            iat: Math.floor(refreshToken.createdAt.getTime() / 1000),
            sub: refreshToken.userId,
          };
        }
      }
      
      return { active: false };
      
    } catch (error) {
      return { active: false };
    }
  }

  async revokeTokenByValue(token, tokenTypeHint) {
    let revoked = false;
    
    try {
      if (!tokenTypeHint || tokenTypeHint === 'access_token') {
        try {
          const tokenInfo = await this.jwtService.verifyAccessToken(token);
          await this.jwtService.revokeToken(tokenInfo.jti);
          revoked = true;
        } catch (error) {
        }
      }
      
      if (!tokenTypeHint || tokenTypeHint === 'refresh_token') {
        try {
          const tokenHash = this.hashToken(token);
          const refreshToken = await prisma.refreshToken.findUnique({
            where: { tokenHash, revokedAt: null },
          });
          
          if (refreshToken) {
            await prisma.refreshToken.updateMany({
              where: { 
                familyId: refreshToken.familyId,
                revokedAt: null,
              },
              data: { revokedAt: new Date() },
            });
            
            await prisma.accessToken.updateMany({
              where: {
                clientId: refreshToken.clientId,
                userId: refreshToken.userId,
                revokedAt: null,
              },
              data: { revokedAt: new Date() },
            });
            
            revoked = true;
          }
        } catch (error) {
        }
      }
      
      return revoked;
    } catch (error) {
      return false;
    }
  }
}