import { JWTService } from '../services/jwt.js';
import { appConfig } from '../config/index.js';

export class WellKnownController {
  constructor() {
    this.jwtService = new JWTService();
  }

  async jwks(req, res) {
    try {
      const jwks = await this.jwtService.getJWKS();
      res.json(jwks);
    } catch (error) {
      console.error('Failed to get JWKS:', error);
      res.status(500).json({
        error: 'server_error',
        error_description: 'Failed to retrieve public keys',
      });
    }
  }

  openidConfiguration(req, res) {
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    
    res.json({
      issuer: appConfig.jwt.issuer,
      authorization_endpoint: `${baseUrl}/oauth/authorize`,
      token_endpoint: `${baseUrl}/oauth/token`,
      jwks_uri: `${baseUrl}/.well-known/jwks.json`,
      response_types_supported: ['code'],
      subject_types_supported: ['public'],
      id_token_signing_alg_values_supported: ['RS256'],
      scopes_supported: [
        'openid',
        'profile', 
        'email',
        'read:profile',
        'write:profile', 
        'read:email'
      ],
      token_endpoint_auth_methods_supported: [
        'client_secret_basic',
        'client_secret_post',
        'none' // For public clients
      ],
      claims_supported: [
        'iss',
        'sub',
        'aud',
        'iat',
        'exp',
        'auth_time',
        'nonce',
        'email',
        'email_verified',
        'name',
        'given_name',
        'family_name',
        'picture'
      ],
      code_challenge_methods_supported: ['S256'],
      grant_types_supported: [
        'authorization_code',
        'refresh_token',
        'client_credentials'
      ],
      response_modes_supported: ['query', 'fragment'],
      service_documentation: `${baseUrl}/docs`,
      ui_locales_supported: ['en'],
    });
  }
}