#!/bin/bash

echo "=== OAuth 2.0 Server Complete Test Suite ==="

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# 1. Health check
echo -e "${GREEN}1. Health Check:${NC}"
curl -s http://localhost:3000/health | jq
echo ""

# 2. OpenID Connect Discovery
echo -e "${GREEN}2. OpenID Connect Discovery:${NC}"
curl -s http://localhost:3000/.well-known/openid_configuration | jq '.issuer, .authorization_endpoint, .token_endpoint'
echo ""

# 3. JWKS Endpoint
echo -e "${GREEN}3. JWKS Endpoint:${NC}"
curl -s http://localhost:3000/.well-known/jwks.json | jq '.keys | length'
echo "Keys available for token verification"
echo ""

# 4. Client Credentials Flow
echo -e "${GREEN}4. Client Credentials Flow:${NC}"
echo "Getting access token using client credentials..."
CLIENT_RESPONSE=$(curl -s -X POST http://localhost:3000/oauth/token \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=client_credentials&client_id=demo-confidential-client&client_secret=super-secret-client-secret&scope=openid profile")

if echo "$CLIENT_RESPONSE" | jq -e '.access_token' > /dev/null; then
    echo -e "${GREEN}✓ Client credentials token obtained${NC}"
    CLIENT_TOKEN=$(echo $CLIENT_RESPONSE | jq -r '.access_token')
    echo "Token: ${CLIENT_TOKEN:0:50}..."
else
    echo -e "${RED}✗ Failed to get client credentials token${NC}"
    echo $CLIENT_RESPONSE | jq
fi
echo ""

# 5. Token Introspection (Active)
echo -e "${GREEN}5. Token Introspection (Active Token):${NC}"
INTROSPECT_RESPONSE=$(curl -s -X POST http://localhost:3000/oauth/introspect \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -u "demo-confidential-client:super-secret-client-secret" \
  -d "token=${CLIENT_TOKEN}&token_type_hint=access_token")

if echo "$INTROSPECT_RESPONSE" | jq -e '.active == true' > /dev/null; then
    echo -e "${GREEN}✓ Token is active${NC}"
    echo $INTROSPECT_RESPONSE | jq '.active, .client_id, .scope'
else
    echo -e "${RED}✗ Token introspection failed or token inactive${NC}"
    echo $INTROSPECT_RESPONSE | jq
fi
echo ""

# 6. Token Revocation
echo -e "${GREEN}6. Token Revocation:${NC}"
REVOKE_RESPONSE=$(curl -s -X POST http://localhost:3000/oauth/revoke \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -u "demo-confidential-client:super-secret-client-secret" \
  -d "token=${CLIENT_TOKEN}&token_type_hint=access_token")

if echo "$REVOKE_RESPONSE" | jq -e '.revoked == true' > /dev/null; then
    echo -e "${GREEN}✓ Token revoked successfully${NC}"
else
    echo -e "${RED}✗ Token revocation failed${NC}"
    echo $REVOKE_RESPONSE | jq
fi
echo ""

# 7. Token Introspection (Revoked)
echo -e "${GREEN}7. Token Introspection (Revoked Token):${NC}"
INTROSPECT_REVOKED=$(curl -s -X POST http://localhost:3000/oauth/introspect \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -u "demo-confidential-client:super-secret-client-secret" \
  -d "token=${CLIENT_TOKEN}&token_type_hint=access_token")

if echo "$INTROSPECT_REVOKED" | jq -e '.active == false' > /dev/null; then
    echo -e "${GREEN}✓ Revoked token correctly shows as inactive${NC}"
else
    echo -e "${RED}✗ Revoked token still shows as active${NC}"
fi
echo $INTROSPECT_REVOKED | jq
echo ""

# 8. Authorization Code Flow Instructions
echo -e "${YELLOW}8. Authorization Code Flow (Manual Steps Required):${NC}"
echo ""
echo "To test the Authorization Code Flow, follow these steps:"
echo ""
echo -e "${YELLOW}Step 1:${NC} Open this URL in your browser:"
echo "http://localhost:3000/oauth/login?response_type=code&client_id=demo-public-client&redirect_uri=http://localhost:3001/auth/callback&scope=openid%20profile%20email&state=test-state&code_challenge=H80ZMdBliqtqv6MISvHC-nVKsM98RytDYm2F55fQnHk&code_challenge_method=S256"
echo ""
echo -e "${YELLOW}Step 2:${NC} Login with:"
echo "  Email: test@example.com"
echo "  Password: password123"
echo ""
echo -e "${YELLOW}Step 3:${NC} Copy the 'code' parameter from the redirect URL"
echo ""
echo "Now run the test_auth_code.sh script with code"
echo "Example: ./test_auth_code.sh code"