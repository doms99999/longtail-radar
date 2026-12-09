/**
 * Jupiter Aggregator client — live quotes and swap-transaction building.
 *
 * API version verified live on 2026-12-09 from the build VM:
 * - The legacy v6 host (`quote-api.jup.ag/v6`) no longer answers.
 * - `https://api.jup.ag/swap/v1` answers keyless: GET /quote returns a
 *   real SOL->USDC quote and POST /swap builds a serialized
 *   VersionedTransaction. Tokenized stocks (xStocks such as TSLAx) route
 *   through the same API because they are ordinary Solana mints.
 *
 * This module only fetches quotes and asks Jupiter to BUILD a swap
 * transaction. Signing/sending happens in `executeSwap` (solana.ts) via
 * Mobile Wallet Adapter — the user's wallet always reviews and approves.
 */
export const JUPITER_API_BASE = 'https://api.jup.ag/swap/v1';

export const SOL_MINT = 'So11111111111111111111111111111111111111112';
export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

export interface JupiterQuote {
  inputMint: string;
  inAmount: string;
  outputMint: string;
  outAmount: string;
  otherAmountThreshold: string;
  swapMode: string;
  slippageBps: number;
  priceImpactPct: string;
  routePlan: Array<{
    swapInfo: {
      ammKey: string;
      label?: string;
      inputMint: string;
      outputMint: string;
      inAmount: string;
      outAmount: string;
      feeAmount: string;
      feeMint: string;
    };
    percent: number;
  }>;
  timeTaken?: number;
}

/** Fetch a live ExactIn quote. Amounts are raw integer strings. */
export async function fetchQuote(
  inputMint: string,
  outputMint: string,
  amountRaw: string,
  slippageBps: number,
): Promise<JupiterQuote> {
  const url =
    `${JUPITER_API_BASE}/quote?inputMint=${inputMint}` +
    `&outputMint=${outputMint}&amount=${amountRaw}&slippageBps=${slippageBps}`;
  const res = await fetch(url, {headers: {accept: 'application/json'}});
  if (!res.ok) {
    let detail = '';
    try {
      const body = (await res.json()) as {error?: string};
      detail = body?.error ? `: ${body.error}` : '';
    } catch {
      // Non-JSON error body — the status alone is the message.
    }
    throw new Error(
      res.status === 404
        ? 'Jupiter found no route for this pair.'
        : `Jupiter quote failed (${res.status})${detail}`,
    );
  }
  return (await res.json()) as JupiterQuote;
}

export interface JupiterSwapBuild {
  swapTransaction: string;
  lastValidBlockHeight: number;
}

/** Ask Jupiter to build the serialized swap transaction for a quote. */
export async function fetchSwapTransaction(
  quote: JupiterQuote,
  userPublicKey: string,
): Promise<JupiterSwapBuild> {
  const res = await fetch(`${JUPITER_API_BASE}/swap`, {
    method: 'POST',
    headers: {accept: 'application/json', 'content-type': 'application/json'},
    body: JSON.stringify({
      quoteResponse: quote,
      userPublicKey,
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
    }),
  });
  if (!res.ok) {
    let detail = '';
    try {
      const body = (await res.json()) as {error?: string};
      detail = body?.error ? `: ${body.error}` : '';
    } catch {
      // Non-JSON error body.
    }
    throw new Error(`Jupiter could not build the swap (${res.status})${detail}`);
  }
  return (await res.json()) as JupiterSwapBuild;
}

/**
 * Convert a user-typed decimal amount ("1.25") to a raw integer string
 * for the given decimals, using string math only (no float rounding).
 * Returns null for empty/invalid input or excess fractional digits.
 */
export function toRawAmount(amount: string, decimals: number): string | null {
  const trimmed = amount.trim().replace(',', '.');
  if (!/^\d*(\.\d*)?$/.test(trimmed) || trimmed === '' || trimmed === '.') {
    return null;
  }
  const [intPart, fracPart = ''] = trimmed.split('.');
  if (fracPart.length > decimals) {
    return null;
  }
  const raw = `${intPart || '0'}${fracPart.padEnd(decimals, '0')}`.replace(
    /^0+(?=\d)/,
    '',
  );
  return raw === '0' ? null : raw;
}

/** Format a raw integer string back to a trimmed decimal string. */
export function fromRawAmount(raw: string, decimals: number): string {
  const padded = raw.padStart(decimals + 1, '0');
  const intPart = padded.slice(0, padded.length - decimals || undefined);
  const fracPart =
    decimals > 0 ? padded.slice(padded.length - decimals) : '';
  const frac = fracPart.replace(/0+$/, '');
  return frac ? `${intPart}.${frac}` : intPart;
}
