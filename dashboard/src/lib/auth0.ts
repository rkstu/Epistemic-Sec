import { Auth0Client } from "@auth0/nextjs-auth0/server";

// Auth0 Token Vault integration via @auth0/nextjs-auth0 v4.
// The Auth0Client provides:
//   - auth0.getSession() — reads connectionTokenSets (Token Vault data)
//   - auth0.connectAccount() — initiates Token Vault Connected Accounts flow
//   - auth0.getAccessTokenForConnection() — RFC 8693 token exchange
//   - auth0.middleware() — handles auth callbacks and token refresh
export const auth0 = new Auth0Client({
  authorizationParameters: {
    scope: "openid profile email offline_access create:me:connected_accounts",
    audience: `https://${process.env.AUTH0_DOMAIN}/me/`,
  },
});
