/** Shared types for CoinGecko API responses used by LongTail Radar. */

export interface MarketToken {
  id: string;
  symbol: string;
  name: string;
  image: string;
  current_price: number;
  market_cap: number | null;
  market_cap_rank: number | null;
  total_volume: number | null;
  price_change_percentage_24h: number | null;
  price_change_percentage_7d_in_currency?: number | null;
  sparkline_in_7d?: {price: number[]};
}

export interface TrendingToken {
  id: string;
  name: string;
  symbol: string;
  thumb: string;
  market_cap_rank: number | null;
  price_btc: number;
  score: number;
}

export interface SearchResultToken {
  id: string;
  name: string;
  symbol: string;
  thumb: string;
  market_cap_rank: number | null;
}

export interface TokenDetail {
  id: string;
  symbol: string;
  name: string;
  image: {large?: string; small?: string; thumb?: string};
  description?: {en?: string};
  market_data: {
    current_price: {usd: number};
    price_change_percentage_24h: number | null;
    price_change_percentage_7d: number | null;
    price_change_percentage_30d: number | null;
    market_cap: {usd: number | null};
    total_volume: {usd: number | null};
    circulating_supply: number | null;
    total_supply: number | null;
    max_supply: number | null;
    ath: {usd: number | null};
    atl: {usd: number | null};
  };
  links?: {
    homepage?: string[];
  };
}

export interface PricePoint {
  /** Unix timestamp in ms */
  t: number;
  price: number;
}

export interface DexPool {
  id: string;
  attributes: {
    name: string;
    base_token_price_usd: string | null;
    quote_token_price_usd: string | null;
    reserve_in_usd: string | null;
    volume_usd: {h24: string | null};
    pool_created_at: string | null;
  };
  relationships?: {
    dex?: {data?: {id?: string}};
  };
}
