// Relay ("TURN") for online matches, from Metered (metered.ca, free plan).
// When the two players' networks block a direct connection (phone data, some routers), the
// match goes through this relay instead. Fill in your Metered app and its API key:
//   app:    the name before ".metered.live" in your dashboard (e.g. "fightfriends")
//   apiKey: Dashboard → your app → "TURN Credentials" → API key
// The key is meant to be used from web pages (every player's browser asks Metered for a short
// access with it), so it is visible in the site's code: in the Metered dashboard, allow only
// chatiacreator.github.io. Empty = no relay (direct connections only).
export const TURN = { app: '', apiKey: '' };
