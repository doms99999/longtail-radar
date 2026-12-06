/**
 * Central configuration for LongTail Radar.
 *
 * CoinGecko API key:
 * - During the Long Tail hackathon, builders receive a complimentary
 *   CoinGecko Analyst plan key (claimed via the hackathon access form).
 * - Paste that key below (one line) and the app will automatically use the
 *   Pro API base URL with the `x-cg-pro-api-key` header.
 * - Leave it as the placeholder and the app falls back to the public Demo
 *   API base URL, which works keyless for the endpoints used here
 *   (subject to public rate limits).
 *
 * NEVER commit a real key to a public repository. For a production build,
 * load this value from react-native-config / a secrets manager instead.
 */
export const COINGECKO_API_KEY = 'PASTE_YOUR_COINGECKO_API_KEY_HERE';

export const hasProKey = (): boolean =>
  COINGECKO_API_KEY.length > 0 &&
  COINGECKO_API_KEY !== 'PASTE_YOUR_COINGECKO_API_KEY_HERE';

/** Base URL switches automatically depending on whether a Pro key is set. */
export const COINGECKO_BASE_URL = hasProKey()
  ? 'https://pro-api.coingecko.com/api/v3'
  : 'https://api.coingecko.com/api/v3';

/** Header name differs between Pro and Demo/public plans. */
export const coingeckoHeaders = (): Record<string, string> => {
  if (hasProKey()) {
    return {accept: 'application/json', 'x-cg-pro-api-key': COINGECKO_API_KEY};
  }
  return {accept: 'application/json'};
};

/** Public Solana RPC endpoint used for read-only balance lookups. */
export const SOLANA_RPC_URL = 'https://api.mainnet-beta.solana.com';
export const SOLANA_CLUSTER = 'mainnet-beta' as const;

/** App identity shown to the wallet during Mobile Wallet Adapter auth. */
export const APP_IDENTITY = {
  name: 'LongTail Radar',
  uri: 'https://github.com/doms99999/longtail-radar',
  icon: 'favicon.ico',
};
