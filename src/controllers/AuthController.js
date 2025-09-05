import { prisma } from '../lib/prisma.js';
import { OAuthError } from '../middleware/error.js';
import { nanoid } from 'nanoid';
import { appConfig } from '../config/index.js';

export class AuthController {
  async authorize(req, res, next) {
    try {
      const query = req.validatedQuery;
      
      const client = await this.validateClient(query.client_id, query.redirect_uri);
      
      this.validatePKCE(query.code_challenge_method, query.redirect_uri, query.state);
      
      const validScopes = await this.validateScopes(query.scope, client);
      
      const userId = req.user.id;
      const consentRequired = await this.checkConsentRequired(userId, client.id, validScopes);
      
      if (consentRequired && appConfig.oauth.consentRequired) {
        const consentCode = nanoid();
        
        console.log('🔒 Consent required for scopes:', validScopes);
      }
      
      const authCode = await this.generateAuthorizationCode({
        clientId: client.id,
        userId,
        redirectUri: query.redirect_uri,
        scopes: validScopes,
        codeChallenge: query.code_challenge,
        codeChallengeMethod: query.code_challenge_method,
      });
      
      await this.logAuthorizationEvent(client.id, userId, validScopes, query.redirect_uri, req);
      
      const redirectUrl = new URL(query.redirect_uri);
      redirectUrl.searchParams.set('code', authCode);
      if (query.state) redirectUrl.searchParams.set('state', query.state);
      
      console.log('✅ Authorization code generated for client:', client.name);
      res.redirect(302, redirectUrl.toString());
      
    } catch (error) {
      if (error instanceof OAuthError) {
        return this.redirectWithError(res, req.query.redirect_uri, req.query.state,
          error.error, error.errorDescription);
      }
      next(error);
    }
  }

  async login(req, res) {
    const params = req.query;
    
    res.send(`
      <html>
      <head><title>OAuth Demo Login</title></head>
      <body style="font-family: Arial, sans-serif; max-width: 500px; margin: 50px auto;">
        <h2>OAuth 2.0 Demo Login</h2>
        <form method="GET" action="/oauth/authorize">
          <input type="hidden" name="response_type" value="${params.response_type || ''}">
          <input type="hidden" name="client_id" value="${params.client_id || ''}">
          <input type="hidden" name="redirect_uri" value="${params.redirect_uri || ''}">
          <input type="hidden" name="scope" value="${params.scope || ''}">
          <input type="hidden" name="state" value="${params.state || ''}">
          <input type="hidden" name="code_challenge" value="${params.code_challenge || ''}">
          <input type="hidden" name="code_challenge_method" value="${params.code_challenge_method || ''}">
          
          <div style="margin-bottom: 15px;">
            <label>Select User (Demo):</label><br>
            <select name="user_id" style="width: 100%; padding: 8px;">
              <option value="">-- Select User --</option>
              <option value="test-user-id">Test User (test@example.com)</option>
              <option value="admin-user-id">Admin User (admin@example.com)</option>
            </select>
          </div>
          
          <button type="submit" style="width: 100%; padding: 10px; background: #007bff; color: white; border: none; border-radius: 4px;">
            Login & Authorize
          </button>
        </form>
        
        <div style="margin-top: 20px; padding: 15px; background: #f8f9fa; border-radius: 4px;">
          <h4>Demo Instructions:</h4>
          <p>1. Select a demo user above</p>
          <p>2. Click "Login & Authorize"</p>
          <p>3. You'll be redirected back with an authorization code</p>
        </div>
      </body>
      </html>
    `);
  }

  async authenticateUser(req, res, next) {
    const userId = req.query.user_id || req.headers['x-user-id'];
    
    if (!userId) {
      return res.redirect(`/oauth/login?${new URLSearchParams(req.query).toString()}`);
    }

    try {
      const user = await prisma.user.findUnique({
        where: { id: userId },
      });

      if (!user || !user.isActive) {
        throw new OAuthError('access_denied', 'User not found or inactive');
      }

      req.user = user;
      next();
    } catch (error) {
      next(error);
    }
  }


  async validateClient(clientId, redirectUri) {
    const client = await prisma.client.findUnique({
      where: { clientId, isActive: true },
    });
    
    if (!client) {
      throw new OAuthError('invalid_client', 'Client not found or inactive');
    }

    if (!client.redirectUris.includes(redirectUri)) {
      throw new OAuthError('invalid_request', 'Invalid redirect URI');
    }

    return client;
  }

  validatePKCE(codeChallengeMethod, redirectUri, state) {
    if (codeChallengeMethod !== 'S256') {
      throw new OAuthError('invalid_request', 'Only S256 code challenge method is supported');
    }
  }

  async validateScopes(scopeParam, client) {
    const requestedScopes = scopeParam ? scopeParam.split(' ') : ['openid'];
    const validScopes = requestedScopes.filter(scope => 
      client.scopes.includes(scope)
    );
    
    if (validScopes.length === 0) {
      throw new OAuthError('invalid_scope', 'No valid scopes requested');
    }

    return validScopes;
  }

  async checkConsentRequired(userId, clientId, scopes) {
    try {
      const existingConsent = await prisma.userConsent.findUnique({
        where: { 
          userId_clientId: { userId, clientId },
          revokedAt: null,
        },
      });
      
      if (!existingConsent) return true;
      
      const newScopes = scopes.filter(scope => 
        !existingConsent.scopes.includes(scope)
      );
      
      return newScopes.length > 0;
    } catch {
      return true; // If we can't check, require consent for safety
    }
  }

  async generateAuthorizationCode({ clientId, userId, redirectUri, scopes, codeChallenge, codeChallengeMethod }) {
    const code = nanoid(32);
    const expiresAt = new Date(Date.now() + appConfig.oauth.authorizationCodeTtl * 1000);
    
    await prisma.authorizationCode.create({
      data: {
        code,
        clientId,
        userId,
        redirectUri,
        scopes,
        codeChallenge,
        codeChallengeMethod,
        expiresAt,
      },
    });
    
    return code;
  }

  async logAuthorizationEvent(clientId, userId, scopes, redirectUri, req) {
    await prisma.auditLog.create({
      data: {
        action: 'authorization_granted',
        resource: 'authorization_code',
        clientId,
        userId,
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
        metadata: {
          scopes,
          redirectUri,
        },
      },
    });
  }

  redirectWithError(res, redirectUri, state, error, errorDescription) {
    try {
      const redirectUrl = new URL(redirectUri);
      redirectUrl.searchParams.set('error', error);
      if (errorDescription) {
        redirectUrl.searchParams.set('error_description', errorDescription);
      }
      if (state) {
        redirectUrl.searchParams.set('state', state);
      }
      
      res.redirect(302, redirectUrl.toString());
    } catch {
      res.status(400).json({
        error,
        error_description: errorDescription,
      });
    }
  }
}