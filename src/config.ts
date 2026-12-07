/**
 * Central configuration for LongTail Radar.
 *
 * CoinGecko API key resolution (first match wins):
 * 1. The key the user pasted in the in-app Settings screen. It is stored
 *    only in AsyncStorage on the user's own device (see
 *    `src/store/apiKeyStore.ts`) and can be saved or cleared at any time
 *    without reinstalling — every request reads the current value.
 * 2. The compile-time constant below, kept as a developer convenience for
 *    private builds. Leave it as the placeholder in this public repo.
 *
 * With a key, requests go to the Pro API base URL with the
 * `x-cg-pro-api-key` header (higher rate limits, and the onchain DEX
 * pools endpoint answers instead of 401). Without a key, the app uses
 * the public API base URL keyless (lower rate limits; pools hidden).
 *
 * NEVER commit a real key to a public repository.
 */
import {getDeviceApiKey} from './store/apiKeyStore';

export const COINGECKO_API_KEY = 'PASTE_YOUR_COINGECKO_API_KEY_HERE';

const PLACEHOLDER = 'PASTE_YOUR_COINGECKO_API_KEY_HERE';

/** The API key in effect right now, or null when running keyless. */
export const getActiveApiKey = (): string | null => {
  const deviceKey = getDeviceApiKey();
  if (deviceKey) {
    return deviceKey;
  }
  if (COINGECKO_API_KEY.length > 0 && COINGECKO_API_KEY !== PLACEHOLDER) {
    return COINGECKO_API_KEY;
  }
  return null;
};

export const hasProKey = (): boolean => getActiveApiKey() !== null;

/**
 * Base URL for the current key state. Resolved per request (not once at
 * module load) so a key saved in Settings applies to the next request.
 */
export const getCoinGeckoBaseUrl = (): string =>
  hasProKey()
    ? 'https://pro-api.coingecko.com/api/v3'
    : 'https://api.coingecko.com/api/v3';

/** Headers for the current key state, resolved per request. */
export const coingeckoHeaders = (): Record<string, string> => {
  const key = getActiveApiKey();
  if (key) {
    return {accept: 'application/json', 'x-cg-pro-api-key': key};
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
