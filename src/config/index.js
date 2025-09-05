import * as v from 'valibot';
import { config } from 'dotenv';

config();

const configSchema = v.object({
  server: v.object({
    port: v.pipe(v.string(), v.transform(Number), v.integer(), v.minValue(1), v.maxValue(65535)),
    host: v.pipe(v.string(), v.minLength(1)),
    nodeEnv: v.picklist(['development', 'production', 'test']),
    logLevel: v.picklist(['error', 'warn', 'info', 'debug', 'trace']),
  }),
  database: v.object({
    url: v.pipe(v.string(), v.url(), v.startsWith('postgresql://')),
    maxConnections: v.pipe(v.string(), v.transform(Number), v.integer(), v.minValue(1)),
    ssl: v.pipe(v.string(), v.transform(val => val === 'true')),
  }),
  jwt: v.object({
    accessTokenTtl: v.pipe(v.string(), v.transform(Number), v.integer(), v.minValue(300)), // 5 min minimum
    refreshTokenTtl: v.pipe(v.string(), v.transform(Number), v.integer(), v.minValue(86400)), // 1 day minimum
    issuer: v.pipe(v.string(), v.url()),
    audience: v.pipe(v.string(), v.transform(s => s.split(','))),
  }),
  security: v.object({
    privateKeyPath: v.pipe(v.string(), v.minLength(1)),
    publicKeyPath: v.pipe(v.string(), v.minLength(1)),
    keyRotationInterval: v.pipe(v.string(), v.transform(Number), v.integer(), v.minValue(86400)), // 1 day minimum
    passwordSaltRounds: v.pipe(v.string(), v.transform(Number), v.integer(), v.minValue(10), v.maxValue(15)),
    rateLimitWindowMs: v.pipe(v.string(), v.transform(Number), v.integer()),
    rateLimitMaxRequests: v.pipe(v.string(), v.transform(Number), v.integer()),
  }),
  oauth: v.object({
    authorizationCodeTtl: v.pipe(v.string(), v.transform(Number), v.integer(), v.minValue(600)), // 10 min minimum
    pkceCodeChallengeLength: v.pipe(v.string(), v.transform(Number), v.integer(), v.minValue(43), v.maxValue(128)),
    consentRequired: v.pipe(v.string(), v.transform(val => val === 'true')),
  }),
  observability: v.object({
    enableTracing: v.pipe(v.string(), v.transform(val => val === 'true')),
    enableMetrics: v.pipe(v.string(), v.transform(val => val === 'true')),
    otlpEndpoint: v.optional(v.pipe(v.string(), v.url())),
  }),
  cors: v.object({
    allowedOrigins: v.optional(v.pipe(v.string(), v.transform(s => s.split(',')))),
  }),
});

const rawConfig = {
  server: {
    port: process.env.PORT || '3000',
    host: process.env.HOST || '0.0.0.0',
    nodeEnv: process.env.NODE_ENV || 'development',
    logLevel: process.env.LOG_LEVEL || 'info',
  },
  database: {
    url: process.env.DATABASE_URL,
    maxConnections: process.env.DATABASE_MAX_CONNECTIONS || '20',
    ssl: process.env.DATABASE_SSL || 'false',
  },
  jwt: {
    accessTokenTtl: process.env.JWT_ACCESS_TTL || '900', // 15 minutes
    refreshTokenTtl: process.env.JWT_REFRESH_TTL || '1209600', // 14 days
    issuer: process.env.JWT_ISSUER || 'http://localhost:3000',
    audience: process.env.JWT_AUDIENCE || 'http://localhost:3000',
  },
  security: {
    privateKeyPath: process.env.PRIVATE_KEY_PATH || './keys/private.pem',
    publicKeyPath: process.env.PUBLIC_KEY_PATH || './keys/public.pem',
    keyRotationInterval: process.env.KEY_ROTATION_INTERVAL || '7776000', // 90 days
    passwordSaltRounds: process.env.PASSWORD_SALT_ROUNDS || '12',
    rateLimitWindowMs: process.env.RATE_LIMIT_WINDOW || '900000', // 15 minutes
    rateLimitMaxRequests: process.env.RATE_LIMIT_MAX || '100',
  },
  oauth: {
    authorizationCodeTtl: process.env.OAUTH_CODE_TTL || '600', // 10 minutes
    pkceCodeChallengeLength: process.env.PKCE_LENGTH || '43',
    consentRequired: process.env.CONSENT_REQUIRED || 'true',
  },
  observability: {
    enableTracing: process.env.ENABLE_TRACING || 'true',
    enableMetrics: process.env.ENABLE_METRICS || 'true',
    otlpEndpoint: process.env.OTLP_ENDPOINT,
  },
  cors: {
    allowedOrigins: process.env.ALLOWED_ORIGINS,
  },
};

export const appConfig = v.parse(configSchema, rawConfig);