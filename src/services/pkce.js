import { webcrypto as crypto } from 'node:crypto';
import * as v from 'valibot';

const pkceVerifierSchema = v.pipe(
  v.string(),
  v.minLength(43),
  v.maxLength(128),
  v.regex(/^[A-Za-z0-9\-._~]+$/)
);

const pkceChallengeSchema = v.pipe(
  v.string(),
  v.minLength(43),
  v.maxLength(128),
  v.regex(/^[A-Za-z0-9\-._~]+$/)
);

export class PKCEService {
  async generateCodeVerifier() {
    const array = new Uint8Array(32);
    crypto.getRandomValues(array);
    
    const base64 = btoa(String.fromCharCode(...array))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=/g, '');
      
    v.parse(pkceVerifierSchema, base64);
    return base64;
  }
  
  async generateCodeChallenge(verifier) {
    v.parse(pkceVerifierSchema, verifier);
    
    const encoder = new TextEncoder();
    const data = encoder.encode(verifier);
    const digest = await crypto.subtle.digest('SHA-256', data);
    
    const base64 = btoa(String.fromCharCode(...new Uint8Array(digest)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=/g, '');
      
    v.parse(pkceChallengeSchema, base64);
    return base64;
  }
  
  async verifyChallenge(verifier, challenge) {
    try {
      v.parse(pkceVerifierSchema, verifier);
      v.parse(pkceChallengeSchema, challenge);
      
      const computed = await this.generateCodeChallenge(verifier);
      
      const encoder = new TextEncoder();
      const computedBytes = encoder.encode(computed);
      const challengeBytes = encoder.encode(challenge);
      
      if (computedBytes.length !== challengeBytes.length) {
        return false;
      }
      
      let result = 0;
      for (let i = 0; i < computedBytes.length; i++) {
        result |= computedBytes[i] ^ challengeBytes[i];
      }
      
      return result === 0;
    } catch {
      return false;
    }
  }
  
  async generateChallengePair() {
    const codeVerifier = await this.generateCodeVerifier();
    const codeChallenge = await this.generateCodeChallenge(codeVerifier);
    
    return {
      codeVerifier,
      codeChallenge,
      codeChallengeMethod: 'S256',
    };
  }
}