/**
 * Auth0 development tenant (ROL-12). These values are public: every browser that opens the app receives them.
 * No secret ever goes here. The production tenant is set up with the deployment (ROL-43).
 */
export const environment = {
  auth0: {
    domain: 'rolomail-dev.ca.auth0.com',
    clientId: 'oLLc1DRVEmuhexOzrq92dDBWZyxCnLn8',
    // The API the access token is meant for; the backend refuses tokens for any other audience.
    audience: 'https://rolomail-api',
  },
};
