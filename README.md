# OAuth 2.0 Authorization Server

A Node.js OAuth 2.0 authorization server implementation with PKCE support, built with Express.js, Prisma ORM, and PostgreSQL.

## Features

- **OAuth 2.0 Compliance**: Full OAuth 2.0 authorization server implementation
- **PKCE Support**: Proof Key for Code Exchange for enhanced security
- **Multiple Grant Types**: Authorization code, client credentials, and refresh token flows
- **JWT Tokens**: Secure token generation with RS256 algorithm
- **Rate Limiting**: Built-in rate limiting for security
- **Database Integration**: Prisma ORM with PostgreSQL backend
- **Comprehensive Logging**: Structured logging with Pino
- **Security Headers**: Helmet.js for security headers
- **Docker Support**: Containerized deployment ready

## Tech Stack

- **Runtime**: Node.js 22+
- **Framework**: Express.js 5.0
- **Database**: PostgreSQL with Prisma ORM
- **Validation**: Valibot
- **Security**: Helmet, CORS, bcrypt
- **Logging**: Pino with structured JSON logging
- **Caching**: Redis support
- **Authentication**: JWT with RS256

## Installation

### Prerequisites

- Node.js 22 or higher
- PostgreSQL database
- Redis (optional, for caching)

### Setup

1. **Clone and install dependencies**:
   ```bash
   git clone 
   cd oauth
   npm install
   ```

2. **Environment Configuration**:
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

3. **Generate RSA Key Pair**:
   ```bash
   mkdir -p keys
   openssl genrsa -out keys/private.pem 2048
   openssl rsa -in keys/private.pem -pubout -out keys/public.pem
   ```

4. **Database Setup**:
   ```bash
   # Run database migrations
   npm run db:migrate
   
   # Seed with initial data
   npm run db:seed
   ```

5. **Start the Server**:
   ```bash
   # Development mode
   npm run dev
   
   # Production mode
   npm start
   ```

## API Endpoints

### Core OAuth 2.0 Endpoints

- `GET /oauth/authorize` - Authorization endpoint
- `POST /oauth/token` - Token exchange endpoint
- `POST /oauth/introspect` - Token introspection
- `POST /oauth/revoke` - Token revocation

### Discovery & JWKS

- `GET /.well-known/openid_configuration` - OpenID Connect discovery
- `GET /.well-known/jwks.json` - JSON Web Key Set

### Health & Monitoring

- `GET /health` - Health check endpoint
- `GET /` - Server information and available endpoints

## Database Schema

The application uses Prisma with the following main models:

- **Client**: OAuth clients (applications)
- **User**: End users
- **AuthorizationCode**: Short-lived authorization codes
- **AccessToken**: Bearer access tokens
- **RefreshToken**: Long-lived refresh tokens
- **Scope**: Available permission scopes
- **UserConsent**: User consent records
- **AuditLog**: Security audit trail
- **KeyRotation**: JWT signing key management

## Docker Deployment

### Using Docker Compose

```bash
# Start all services (app, database)
docker-compose up -d

# Check logs
docker-compose logs -f oauth-server

# Stop services
docker-compose down
```

### Standalone Docker

```bash
# Build image
docker build -t oauth-server .

# Run container
docker run -p 3000:3000 \
  -e DATABASE_URL="postgresql://user:pass@host:5432/oauth" \
  oauth-server
```

## Configuration

Key environment variables:

```bash
# Database
DATABASE_URL=postgresql://oauth:password@localhost:5432/oauth

# JWT Settings
JWT_ISSUER=http://localhost:3000
JWT_AUDIENCE=your-api-audience
PRIVATE_KEY_PATH=./keys/private.pem
PUBLIC_KEY_PATH=./keys/public.pem

# Server
PORT=3000
NODE_ENV=development
LOG_LEVEL=info

# Security
CORS_ALLOWED_ORIGINS=http://localhost:3000,http://localhost:3001
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100
```

## OAuth 2.0 Flow Example

### Authorization Code Grant with PKCE

1. **Generate PKCE parameters** (client-side)
2. **Authorization request**:
   ```
   GET /oauth/authorize?
     response_type=code&
     client_id=your-client-id&
     redirect_uri=https://your-app.com/callback&
     scope=read profile&
     state=random-state&
     code_challenge=challenge&
     code_challenge_method=S256
   ```

3. **Token exchange**:
   ```bash
   POST /oauth/token
   Content-Type: application/x-www-form-urlencoded

   grant_type=authorization_code&
   code=authorization-code&
   client_id=your-client-id&
   redirect_uri=https://your-app.com/callback&
   code_verifier=verifier
   ```

## Development

### Available Scripts

- `npm run dev` - Start development server with hot reload
- `npm run build` - Generate Prisma client
- `npm start` - Start production server
- `npm run db:migrate` - Run database migrations
- `npm run db:seed` - Seed database with test data
- `npm run db:studio` - Open Prisma Studio
- `npm run lint` - Run ESLint
- `npm run format` - Format code with Prettier

### Database Management

```bash
# Create and apply new migration
npm run db:migrate

# Reset database (caution: data loss)
npm run db:reset

# View database in browser
npm run db:studio
```

## Security Features

- **PKCE Mandatory**: All authorization code flows require PKCE
- **Rate Limiting**: Protection against brute force attacks
- **Security Headers**: Comprehensive HTTP security headers via Helmet
- **Token Rotation**: Refresh token rotation for enhanced security
- **Audit Logging**: Complete audit trail of all operations
- **Key Rotation**: Support for JWT signing key rotation

## Testing

Test OAuth flows using the provided test scripts:

```bash

# Run complete OAuth flow test
./test_complete.sh

# Test authorization code flow
./test_auth_code.sh 

```