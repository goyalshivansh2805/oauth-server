# OAuth 2.0 Server API Documentation

## Overview
This is a complete OAuth 2.0 authorization server implementation with PKCE support, JWT tokens, rate limiting, audit logging, and enterprise-grade security features.

## Architecture Overview

### Core Components
- **Express.js** - Web framework
- **Prisma** - Database ORM with PostgreSQL
- **JWT** - Token management with RS256 signing
- **Redis** - Caching and rate limiting
- **PKCE** - Enhanced security for OAuth flows

---

## Application Structure

### Entry Point: `src/app.js`
Main application bootstrap file that:
- Initializes Express application
- Sets up middleware stack (CORS, rate limiting, body parsing)
- Configures routes
- Implements global error handling
- Starts the server

**Key Functions:**
- `createApp()` - Creates and configures Express app
- Error handling middleware for OAuth-specific errors

### Configuration: `src/config/index.js`
Centralized configuration management using environment variables with validation.

**Configuration Sections:**
- **Server**: Port, host, environment, logging level
- **Database**: PostgreSQL connection settings
- **Redis**: Caching and session storage
- **JWT**: Token lifetimes, issuer, audience
- **Security**: Key paths, password hashing, rate limiting
- **OAuth**: Authorization code TTL, PKCE settings
- **Observability**: Tracing and metrics
- **CORS**: Cross-origin request settings

---

## Controllers

### `src/controllers/AuthController.js`
Handles OAuth authorization flow and user authentication.

**Key Methods:**
- `authorize()` - OAuth authorization endpoint
  - Validates client and redirect URI
  - Handles user authentication
  - Manages consent flow
  - Generates authorization codes with PKCE
- `login()` - User login with email/password
- `consent()` - User consent management
- `validateAuthorizationRequest()` - Request validation
- `generateAuthorizationCode()` - Secure code generation
- `handleConsentSubmission()` - Process user consent

### `src/controllers/TokenController.js`
Manages token generation, validation, and OAuth grant types.

**Grant Types Supported:**
1. **Authorization Code Grant** (`handleAuthorizationCodeGrant`)
   - Validates authorization code and PKCE
   - Authenticates client
   - Generates access/refresh token pair

2. **Refresh Token Grant** (`handleRefreshTokenGrant`) 
   - Validates refresh token
   - Implements token rotation for security
   - Maintains token family for revocation

3. **Client Credentials Grant** (`handleClientCredentialsGrant`)
   - Service-to-service authentication
   - No user context required

**Token Management:**
- `introspect()` - Token introspection endpoint
- `revoke()` - Token revocation with family revocation
- `generateTokenPair()` - Creates access/refresh tokens
- `validateRefreshScopes()` - Scope validation for refresh

### `src/controllers/ClientController.js`
Client application management and registration.

**Methods:**
- `register()` - Dynamic client registration
- `getClient()` - Client information retrieval
- `updateClient()` - Client profile updates
- `deleteClient()` - Client removal
- `rotateSecret()` - Client secret rotation
- `validateClientRegistration()` - Registration validation

### `src/controllers/WellKnownController.js`
OAuth discovery endpoints for client configuration.

**Endpoints:**
- `jwks()` - JSON Web Key Set for token verification
- `openidConfiguration()` - OAuth server metadata

### `src/controllers/HealthController.js`
Application health monitoring.

**Method:**
- `check()` - Health status with database connectivity

---

## Services

### `src/services/jwt.js` - JWT Token Service
Comprehensive JWT management with key rotation.

**Features:**
- **Key Management**: Automatic key rotation with database storage
- **Token Generation**: RS256 signed access tokens
- **Token Validation**: Signature and claim verification
- **Revocation Support**: JTI-based token blacklisting

**Key Methods:**
- `generateAccessToken()` - Creates signed JWT with claims
- `verifyAccessToken()` - Validates token signature and claims
- `getJWKS()` - Returns public keys for verification
- `rotateKeys()` - Automated key rotation
- `revokeToken()` - Token revocation

### `src/services/pkce.js` - PKCE Service
Proof Key for Code Exchange implementation for enhanced security.

**Methods:**
- `generateChallenge()` - Creates code challenge/verifier pair
- `verifyChallenge()` - Validates PKCE proof

---

## Middleware

### `src/middleware/error.js`
OAuth-specific error handling with standardized responses.

**Features:**
- `OAuthError` class for OAuth 2.0 error responses
- Global error handler with proper HTTP status codes
- Security-focused error messages

### `src/middleware/rateLimiter.js`
Rate limiting implementation using Redis.

**Features:**
- Per-IP request limiting
- Configurable time windows
- Redis-backed for distributed applications
- Different limits for different endpoints

### `src/middleware/validation.js`
Request validation using Valibot schemas.

**Validation Types:**
- Authorization requests
- Token requests  
- Client registration
- Parameter sanitization

---

## Routes

### `src/routes/auth.js`
OAuth authorization endpoints:
- `GET /authorize` - Authorization endpoint
- `POST /login` - User authentication
- `POST /consent` - User consent

### `src/routes/token.js`
Token management endpoints:
- `POST /token` - Token exchange
- `POST /introspect` - Token introspection
- `POST /revoke` - Token revocation

### `src/routes/clients.js`
Client management endpoints:
- `POST /clients` - Client registration
- `GET /clients/:id` - Client information
- `PUT /clients/:id` - Client updates
- `DELETE /clients/:id` - Client removal

### `src/routes/.well-known/index.js`
Discovery endpoints:
- `GET /.well-known/jwks.json` - Public keys
- `GET /.well-known/openid_configuration` - Server metadata

### `src/routes/health.js`
Health monitoring:
- `GET /health` - Application health status

---

## Database Layer

### `src/lib/prisma.js`
Database connection and ORM configuration using Prisma.

**Features:**
- PostgreSQL connection pooling
- Connection health monitoring
- Graceful shutdown handling

---

## Security Features

### Authentication & Authorization
- **Multi-factor Authentication**: Extensible MFA support
- **Client Authentication**: Secret-based and certificate-based
- **User Consent**: Granular permission management
- **Scope Validation**: Fine-grained access control

### Token Security  
- **JWT with RS256**: Asymmetric key signatures
- **Token Rotation**: Refresh token families
- **Automatic Revocation**: Family-based token revocation
- **Short Lifespans**: Configurable token expiration

### Attack Prevention
- **Rate Limiting**: Request throttling per IP
- **PKCE Support**: Code injection prevention
- **Replay Protection**: Unique token identifiers (JTI)
- **Secure Headers**: CORS and security headers
- **Input Validation**: Comprehensive request sanitization

### Audit & Monitoring
- **Audit Logging**: All OAuth actions logged
- **Security Events**: Failed authentication tracking
- **Health Monitoring**: Application and database health
- **Metrics & Tracing**: OpenTelemetry integration

---

## API Endpoints Summary

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/authorize` | GET | OAuth authorization |
| `/login` | POST | User authentication |
| `/consent` | POST | User consent |
| `/token` | POST | Token exchange |
| `/introspect` | POST | Token validation |
| `/revoke` | POST | Token revocation |
| `/clients` | POST | Client registration |
| `/clients/:id` | GET/PUT/DELETE | Client management |
| `/.well-known/jwks.json` | GET | Public keys |
| `/.well-known/openid_configuration` | GET | Server metadata |
| `/health` | GET | Health check |

---

## Configuration Environment Variables

### Server Configuration
```env
PORT=3000                    # Server port
HOST=0.0.0.0                # Server host
NODE_ENV=production         # Environment
LOG_LEVEL=info              # Logging level
```

### Database Configuration
```env
DATABASE_URL=postgresql://...     # PostgreSQL connection
DATABASE_MAX_CONNECTIONS=20       # Connection pool size
DATABASE_SSL=true                 # SSL enforcement
```

### Security Configuration
```env
PRIVATE_KEY_PATH=./keys/private.pem    # JWT signing key
PUBLIC_KEY_PATH=./keys/public.pem      # JWT verification key
PASSWORD_SALT_ROUNDS=12               # bcrypt rounds
RATE_LIMIT_WINDOW=900000              # Rate limit window (ms)
RATE_LIMIT_MAX=100                    # Max requests per window
```

### OAuth Configuration
```env
JWT_ACCESS_TTL=900              # Access token TTL (seconds)
JWT_REFRESH_TTL=1209600         # Refresh token TTL (seconds)
JWT_ISSUER=https://auth.domain.com    # Token issuer
JWT_AUDIENCE=https://api.domain.com   # Token audience
OAUTH_CODE_TTL=600              # Auth code TTL (seconds)
CONSENT_REQUIRED=true           # Require user consent
```

---

This OAuth 2.0 server provides enterprise-grade authentication and authorization with comprehensive security features, audit logging, and monitoring capabilities.