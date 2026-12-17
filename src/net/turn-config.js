// Relay ("TURN") for online matches, from Metered (metered.ca, free plan).
// When the two players' networks block a direct connection (phone data, some routers), the
// match goes through this relay instead.
// Metered dashboard → TURN Server → Credentials: the credential's Username and Password.
// They are used by every player's browser, so they are visible in the site's code: the worst
// anyone can do with them is spend the free relay quota, and they can be replaced there anytime.
// (Alternative: app + apiKey to ask Metered for short-lived credentials instead.)
// Empty = no relay (direct connections only).
export const TURN = {
  username: '445dab144e165db28a9353d4',
  credential: 'XmnZqbO1lypPsw3O',
  app: '',
  apiKey: '',
};
