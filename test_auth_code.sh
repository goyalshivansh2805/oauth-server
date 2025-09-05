#!/bin/bash

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

echo -e "${GREEN}=== Authorization Code Flow Test Helper ===${NC}"
echo ""

if [ $# -eq 0 ]; then
    echo -e "${YELLOW}Usage: $0 <authorization_code>${NC}"
    echo ""
    echo "To get an authorization code:"
    echo "1. Open this URL in your browser:"
    echo "   http://localhost:3000/oauth/login?response_type=code&client_id=demo-public-client&redirect_uri=http://localhost:3001/auth/callback&scope=openid%20profile%20email&state=test-state&code_challenge=H80ZMdBliqtqv6MISvHC-nVKsM98RytDYm2F55fQnHk&code_challenge_method=S256"
    echo ""
    echo "2. Login with: test@example.com / password123"
    echo ""
    echo "3. Copy the 'code' parameter from the redirect URL"
    echo ""
    echo "4. Run: $0 <your_code_here>"
    echo ""
    exit 1
fi

AUTH_CODE=$1

echo -e "${GREEN}Testing Authorization Code Flow with code: ${AUTH_CODE:0:20}...${NC}"
echo ""

# Exchange code for tokens
echo "1. Exchanging authorization code for tokens..."
TOKEN_RESPONSE=$(curl -s -X POST http://localhost:3000/oauth/token \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=authorization_code&code=${AUTH_CODE}&client_id=demo-public-client&redirect_uri=http://localhost:3001/auth/callback&code_verifier=j9HKnHzClYOGKWSKWADYEBUpgMOryCSakPvT-NUrDP8")

if echo "$TOKEN_RESPONSE" | jq -e '.access_token' > /dev/null; then
    echo -e "${GREEN}✓ Successfully obtained tokens${NC}"
    
    ACCESS_TOKEN=$(echo $TOKEN_RESPONSE | jq -r '.access_token')
    REFRESH_TOKEN=$(echo $TOKEN_RESPONSE | jq -r '.refresh_token')
    
    echo "Access Token: ${ACCESS_TOKEN:0:50}..."
    if [ "$REFRESH_TOKEN" != "null" ]; then
        echo "Refresh Token: ${REFRESH_TOKEN:0:50}..."
    fi
    echo ""
    
    # Test token introspection
    echo "2. Testing token introspection..."
    INTROSPECT_RESPONSE=$(curl -s -X POST http://localhost:3000/oauth/introspect \
      -H "Content-Type: application/x-www-form-urlencoded" \
      -u "demo-confidential-client:super-secret-client-secret" \
      -d "token=${ACCESS_TOKEN}&token_type_hint=access_token")
    
    if echo "$INTROSPECT_RESPONSE" | jq -e '.active == true' > /dev/null; then
        echo -e "${GREEN}✓ Token is active${NC}"
        echo "User: $(echo $INTROSPECT_RESPONSE | jq -r '.username // "N/A"')"
        echo "Scope: $(echo $INTROSPECT_RESPONSE | jq -r '.scope')"
        echo "Client: $(echo $INTROSPECT_RESPONSE | jq -r '.client_id')"
    else
        echo -e "${RED}✗ Token introspection failed${NC}"
        echo $INTROSPECT_RESPONSE | jq
    fi
    echo ""
    
    # Test refresh token if available
    if [ "$REFRESH_TOKEN" != "null" ] && [ "$REFRESH_TOKEN" != "" ]; then
        echo "3. Testing refresh token grant..."
        REFRESH_RESPONSE=$(curl -s -X POST http://localhost:3000/oauth/token \
          -H "Content-Type: application/x-www-form-urlencoded" \
          -d "grant_type=refresh_token&refresh_token=${REFRESH_TOKEN}&client_id=demo-public-client")
        
        if echo "$REFRESH_RESPONSE" | jq -e '.access_token' > /dev/null; then
            echo -e "${GREEN}✓ Successfully refreshed token${NC}"
            NEW_ACCESS_TOKEN=$(echo $REFRESH_RESPONSE | jq -r '.access_token')
            echo "New Access Token: ${NEW_ACCESS_TOKEN:0:50}..."
        else
            echo -e "${RED}✗ Token refresh failed${NC}"
            echo $REFRESH_RESPONSE | jq
        fi
    else
        echo "3. No refresh token available (this is normal for some flows)"
    fi
    echo ""
    
    # Test token revocation
    echo "4. Testing token revocation..."
    REVOKE_RESPONSE=$(curl -s -X POST http://localhost:3000/oauth/revoke \
      -H "Content-Type: application/x-www-form-urlencoded" \
      -u "demo-confidential-client:super-secret-client-secret" \
      -d "token=${ACCESS_TOKEN}&token_type_hint=access_token")
    
    if echo "$REVOKE_RESPONSE" | jq -e '.revoked == true' > /dev/null; then
        echo -e "${GREEN}✓ Token revoked successfully${NC}"
    else
        echo -e "${RED}✗ Token revocation failed${NC}"
        echo $REVOKE_RESPONSE | jq
    fi
    echo ""
    
    echo -e "${GREEN}=== Authorization Code Flow Test Complete ===${NC}"
    
else
    echo -e "${RED}✗ Failed to exchange authorization code for tokens${NC}"
    echo "Response:"
    echo $TOKEN_RESPONSE | jq
    echo ""
    echo "Common issues:"
    echo "- Authorization code already used (codes are single-use)"
    echo "- Authorization code expired (10 minute expiry)"
    echo "- PKCE verification failed (code_verifier doesn't match code_challenge)"
    echo "- Client ID mismatch"
    echo "- Redirect URI mismatch"
fi