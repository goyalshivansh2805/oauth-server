import jwt from 'jsonwebtoken';
import { readFileSync } from 'node:fs';
import { webcrypto as crypto } from 'node:crypto';
import { nanoid } from 'nanoid';
import { appConfig } from '../config/index.js';
import { prisma } from '../lib/prisma.js';

export class JWTService {
  constructor() {
    this.currentKeyPair = null;
    this.initializeKeys();
    this.scheduleKeyRotation();
  }

  async initializeKeys() {
    try {
      const activeKey = await prisma.keyRotation.findFirst({
        where: { isActive: true, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: 'desc' },
      });

      if (activeKey) {
        this.currentKeyPair = {
          private: readFileSync(appConfig.security.privateKeyPath, 'utf8'),
          public: activeKey.publicKey,
          keyId: activeKey.keyId,
        };
      } else {
        await this.rotateKeys();
      }
    } catch (error) {
      console.error('Failed to initialize JWT keys:', error);
      this.currentKeyPair = {
        private: readFileSync(appConfig.security.privateKeyPath, 'utf8'),
        public: readFileSync(appConfig.security.publicKeyPath, 'utf8'),
        keyId: 'default-key',
      };
    }
  }

  async generateAccessToken(payload) {
    if (!this.currentKeyPair) {
      await this.initializeKeys();
    }

    const now = Math.floor(Date.now() / 1000);
    const jti = nanoid(21); // Unique token ID for replay protection

    const claims = {
      iss: appConfig.jwt.issuer,
      aud: Array.isArray(appConfig.jwt.audience) ? appConfig.jwt.audience[0] : appConfig.jwt.audience,
      sub: payload.userId,
      client_id: payload.clientId,
      scope: payload.scopes.join(' '),
      iat: now,
      exp: now + appConfig.jwt.accessTokenTtl,
      jti,
      kid: this.currentKeyPair.keyId,
    };

    const token = jwt.sign(claims, this.currentKeyPair.private, {
      algorithm: 'RS256',
      keyid: this.currentKeyPair.keyId,
    });

    await this.storeTokenHash(jti, payload.clientId, payload.userId, payload.scopes);

    return token;
  }

  async verifyAccessToken(token) {
    try {
      const unverifiedDecoded = jwt.decode(token, { complete: true });
      if (!unverifiedDecoded || !unverifiedDecoded.header.kid) {
        throw new Error('Invalid token format or missing key ID');
      }
      
      const publicKey = await this.getPublicKey(unverifiedDecoded.header);
      
      const decoded = jwt.verify(token, publicKey, {
        algorithms: ['RS256'],
        issuer: appConfig.jwt.issuer,
        audience: Array.isArray(appConfig.jwt.audience) ? appConfig.jwt.audience[0] : appConfig.jwt.audience,
      });

      await this.validateTokenClaims(decoded);

      const isRevoked = await this.isTokenRevoked(decoded.jti);
      if (isRevoked) {
        throw new Error('Token has been revoked');
      }

      return {
        userId: decoded.sub,
        clientId: decoded.client_id,
        scopes: decoded.scope.split(' '),
        jti: decoded.jti,
      };
    } catch (error) {
      throw new Error(`Token validation failed: ${error.message}`);
    }
  }

  async getPublicKey(header) {
    const keyId = header.kid;
    if (!keyId) {
      throw new Error('Missing key ID in token header');
    }

    if (this.currentKeyPair && this.currentKeyPair.keyId === keyId) {
      return this.currentKeyPair.public;
    }

    const keyRecord = await prisma.keyRotation.findUnique({
      where: { keyId },
    });

    if (!keyRecord) {
      throw new Error('Unknown key ID');
    }

    return keyRecord.publicKey;
  }

  async validateTokenClaims(claims) {
    const now = Math.floor(Date.now() / 1000);

    if (claims.exp < now - 300) {
      throw new Error('Token has expired');
    }

    if (claims.iat > now + 300) {
      throw new Error('Token used before issued');
    }

    if (!claims.client_id || !claims.scope) {
      throw new Error('Missing required claims');
    }
  }

  async storeTokenHash(jti, clientId, userId, scopes) {
    try {
      const tokenHash = await this.hashToken(jti);
      await prisma.accessToken.create({
        data: {
          id: jti, // Use JTI as ID for easy lookup
          tokenHash,
          clientId,
          userId,
          scopes,
          expiresAt: new Date(Date.now() + appConfig.jwt.accessTokenTtl * 1000),
        },
      });
    } catch (error) {
      console.error('Failed to store token hash:', error);
    }
  }

  hashToken(token) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
      .then(hash => btoa(String.fromCharCode(...new Uint8Array(hash))));
  }

  async isTokenRevoked(jti) {
    try {
      const token = await prisma.accessToken.findFirst({
        where: {
          id: jti,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
      });

      return !token;
    } catch {
      return true; // If we can't check, assume revoked for security
    }
  }

  async revokeToken(jti) {
    await prisma.accessToken.updateMany({
      where: { id: jti },
      data: { revokedAt: new Date() },
    });
  }

  async rotateKeys() {
    try {
      const keyId = nanoid(21);
      const publicKey = readFileSync(appConfig.security.publicKeyPath, 'utf8');

      await prisma.keyRotation.updateMany({
        where: { isActive: true },
        data: { isActive: false },
      });

      await prisma.keyRotation.create({
        data: {
          keyId,
          publicKey,
          isActive: true,
          expiresAt: new Date(Date.now() + appConfig.security.keyRotationInterval * 1000),
        },
      });

      this.currentKeyPair = {
        private: readFileSync(appConfig.security.privateKeyPath, 'utf8'),
        public: publicKey,
        keyId,
      };

      console.log('✅ JWT keys rotated successfully');
    } catch (error) {
      console.error('Failed to rotate keys:', error);
    }
  }

  scheduleKeyRotation() {
    setInterval(async () => {
      try {
        const activeKey = await prisma.keyRotation.findFirst({
          where: { isActive: true },
        });

        if (activeKey && activeKey.expiresAt <= new Date()) {
          await this.rotateKeys();
        }
      } catch (error) {
        console.error('Key rotation check failed:', error);
      }
    }, 24 * 60 * 60 * 1000); // Check daily
  }

  async getJWKS() {
    const activeKeys = await prisma.keyRotation.findMany({
      where: { isActive: true },
      select: { keyId: true, publicKey: true, algorithm: true },
    });

    return {
      keys: activeKeys.map(key => this.convertToJWK(key)),
    };
  }

  convertToJWK(keyRecord) {
    return {
      kty: 'RSA',
      use: 'sig',
      kid: keyRecord.keyId,
      alg: keyRecord.algorithm,
      x5c: [keyRecord.publicKey.replace(/-----\w+ PUBLIC KEY-----/g, '').replace(/\n/g, '')],
    };
  }
}