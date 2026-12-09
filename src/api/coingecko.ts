/**
 * CoinGecko API client — the core data source of LongTail Radar.
 *
 * Endpoints used:
 * - GET /coins/markets            (Solana ecosystem category: lists, movers, sparklines)
 * - GET /search/trending          (trending coins)
 * - GET /search                   (token search)
 * - GET /coins/{id}               (token detail + market data)
 * - GET /coins/{id}/market_chart  (price history for charts)
 * - GET /onchain/networks/solana/tokens/{address}/pools  (GeckoTerminal DEX pools)
 *
 * Data provided by CoinGecko — https://www.coingecko.com
 */
import {coingeckoHeaders, getCoinGeckoBaseUrl} from '../config';
import {
  DexPool,
  MarketToken,
  PricePoint,
  SearchResultToken,
  TokenDetail,
  TrendingToken,
} from '../types';

async function cgFetch<T>(path: string): Promise<T> {
  // Base URL and headers are resolved per request so an API key saved in
  // Settings takes effect immediately (Pro base + key header when set,
  // public keyless base otherwise).
  const res = await fetch(`${getCoinGeckoBaseUrl()}${path}`, {
    headers: coingeckoHeaders(),
  });
  if (!res.ok) {
    throw new Error(`CoinGecko request failed (${res.status}): ${path}`);
  }
  return (await res.json()) as T;
}

const solanaMarketsQuery =
  'vs_currency=usd&category=solana-ecosystem&price_change_percentage=24h,7d';

/** Top Solana-ecosystem tokens by market cap, with 7d sparklines. */
export async function fetchSolanaMarkets(perPage = 50): Promise<MarketToken[]> {
  return cgFetch<MarketToken[]>(
    `/coins/markets?${solanaMarketsQuery}&order=market_cap_desc&per_page=${perPage}&page=1&sparkline=true`,
  );
}

/**
 * Markets for any CoinGecko category id (tokenized stocks, ETFs,
 * commodities, RWA, memes, AI, DePIN…). Every category id offered in
 * the UI was verified live against this endpoint on 2026-12-09 — see
 * the category list in HomeScreen and STATUS.md.
 */
export async function fetchCategoryMarkets(
  category: string,
  perPage = 50,
): Promise<MarketToken[]> {
  return cgFetch<MarketToken[]>(
    `/coins/markets?vs_currency=usd&category=${category}&price_change_percentage=24h,7d&order=market_cap_desc&per_page=${perPage}&page=1&sparkline=true`,
  );
}

/** Top gainers among Solana-ecosystem tokens (sorted client-side). */
export async function fetchTopMovers(limit = 10): Promise<MarketToken[]> {
  const markets = await cgFetch<MarketToken[]>(
    `/coins/markets?${solanaMarketsQuery}&order=volume_desc&per_page=100&page=1&sparkline=true`,
  );
  return markets
    .filter(t => t.price_change_percentage_24h != null)
    .sort(
      (a, b) =>
        (b.price_change_percentage_24h ?? 0) -
        (a.price_change_percentage_24h ?? 0),
    )
    .slice(0, limit);
}

/** Market rows for an explicit list of CoinGecko ids (watchlist screen). */
export async function fetchMarketsByIds(ids: string[]): Promise<MarketToken[]> {
  if (ids.length === 0) {
    return [];
  }
  return cgFetch<MarketToken[]>(
    `/coins/markets?vs_currency=usd&ids=${ids
      .map(encodeURIComponent)
      .join(',')}&price_change_percentage=24h,7d&sparkline=true`,
  );
}

/** Trending coins on CoinGecko right now. */
export async function fetchTrending(): Promise<TrendingToken[]> {
  const data = await cgFetch<{coins: {item: TrendingToken}[]}>(
    '/search/trending',
  );
  return data.coins.map(c => c.item);
}

/** Full-text token search. */
export async function searchTokens(
  query: string,
): Promise<SearchResultToken[]> {
  const data = await cgFetch<{coins: SearchResultToken[]}>(
    `/search?query=${encodeURIComponent(query)}`,
  );
  return data.coins.slice(0, 25);
}

/** Full token detail (price, stats, description, links). */
export async function fetchTokenDetail(id: string): Promise<TokenDetail> {
  return cgFetch<TokenDetail>(
    `/coins/${id}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false`,
  );
}

/** Price history for the detail chart. `days` = 1, 7, 30 or 90. */
export async function fetchPriceHistory(
  id: string,
  days: number,
): Promise<PricePoint[]> {
  const data = await cgFetch<{prices: [number, number][]}>(
    `/coins/${id}/market_chart?vs_currency=usd&days=${days}`,
  );
  return data.prices.map(([t, price]) => ({t, price}));
}

/**
 * Top DEX pools for a Solana token, via CoinGecko's onchain (GeckoTerminal)
 * API. The token must be identified by its Solana mint address, which the
 * caller resolves from the token detail's Solana platform entry.
 */
export async function fetchSolanaPools(
  tokenAddress: string,
): Promise<DexPool[]> {
  const data = await cgFetch<{data: DexPool[]}>(
    `/onchain/networks/solana/tokens/${tokenAddress}/pools?page=1`,
  );
  return data.data.slice(0, 5);
}

/** Wrapped SOL mint — the tradable SPL form of native SOL. */
export const WRAPPED_SOL_MINT = 'So11111111111111111111111111111111111111112';

/** Extract the Solana mint address from a /coins/{id} detail payload. */
export function solanaAddressOf(detail: TokenDetail): string | null {
  // CoinGecko lists no platform address for the native SOL coin itself
  // (platforms is just {'': ''}), but SOL is of course tradable on
  // Solana as wrapped SOL — without this special case the SOL detail
  // screen wrongly claims "no Solana mint".
  if (detail.id === 'solana') {
    return WRAPPED_SOL_MINT;
  }
  const platforms = (detail as unknown as {platforms?: Record<string, string>})
    .platforms;
  const addr = platforms?.solana;
  return addr && addr.length > 0 ? addr : null;
}
