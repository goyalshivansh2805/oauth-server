import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';
import { appConfig } from './config/index.js';
import { healthRouter } from './routes/health.js';
import { authorizeRouter } from './routes/oauth/authorize.js';
import { tokenRouter } from './routes/oauth/token.js';
import { introspectRouter } from './routes/oauth/introspect.js';
import { revokeRouter } from './routes/oauth/revoke.js';
import { wellKnownRouter } from './routes/.well-known/index.js';
import { errorHandler } from './middleware/error.js';
import { notFound } from './middleware/not-found.js';
import { 
  generalRateLimiter, 
  authRateLimiter, 
  tokenRateLimiter, 
  healthRateLimiter 
} from './middleware/rateLimiter.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'https:'],
      },
    },
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true,
    },
  }));

  app.use(cors({
    origin: appConfig.cors.allowedOrigins || false,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }));

  app.use(compression());

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));
  app.use(cookieParser());

  app.use(pinoHttp({
    level: appConfig.server.logLevel,
    transport: appConfig.server.nodeEnv === 'development' ? {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'SYS:standard',
      },
    } : undefined,
    customLogLevel: function (req, res) {
      if (res.statusCode >= 400) return 'error';
      if (res.statusCode >= 300) return 'warn';
      return 'info';
    },
  }));


  app.use(generalRateLimiter);

  app.use((req, res, next) => {
    req.startTime = Date.now();
    next();
  });

  app.use('/health', healthRateLimiter, healthRouter);

  app.use('/.well-known', generalRateLimiter, wellKnownRouter);
  
  app.use('/oauth', authRateLimiter, authorizeRouter);
  app.use('/oauth', tokenRateLimiter, tokenRouter);
  app.use('/oauth', tokenRateLimiter, introspectRouter);
  app.use('/oauth', tokenRateLimiter, revokeRouter);
  

  app.get('/', (req, res) => {
    res.json({
      name: 'OAuth 2.0 Authorization Server',
      version: '1.0.0',
      status: 'operational',
      endpoints: {
        health: '/health',
        authorize: '/oauth/authorize',
        token: '/oauth/token',
        introspect: '/oauth/introspect',
        revoke: '/oauth/revoke',
        jwks: '/.well-known/jwks.json',
        openid_configuration: '/.well-known/openid_configuration',
        login: '/oauth/login',
      },
      demo: {
        public_client_id: 'demo-public-client',
        confidential_client_id: 'demo-confidential-client',
        test_user: 'test@example.com',
      },
    });
  });

  app.use(notFound);

  app.use(errorHandler);

  return app;
}