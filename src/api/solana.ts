/**
 * Solana helpers: Mobile Wallet Adapter (MWA) connect + sign-message,
 * and read-only SOL balance lookups via a public RPC endpoint.
 *
 * MWA is the Solana Mobile standard that lets this native app talk to the
 * wallet embedded in Solana Seeker (and any MWA-compatible wallet).
 *
 * Note: MWA returns account addresses as base64-encoded public keys
 * (Base64EncodedAddress). We keep that form for follow-up wallet calls and
 * convert to base58 for display and RPC lookups.
 */
import {Buffer} from 'buffer';
import type {Chain} from '@solana-mobile/mobile-wallet-adapter-protocol';
import {
  transact,
  Web3MobileWallet,
} from '@solana-mobile/mobile-wallet-adapter-protocol-web3js';
import {
  Connection,
  LAMPORTS_PER_SOL,
  PublicKey,
  VersionedTransaction,
} from '@solana/web3.js';
import {APP_IDENTITY, SOLANA_CLUSTER, SOLANA_RPC_URL} from '../config';
import {SOL_MINT, USDC_MINT} from './jupiter';

export interface ConnectedWallet {
  /** Base58 address — for display and RPC calls. */
  address: string;
  /** Base64 address exactly as returned by MWA — for wallet calls. */
  mwaAddress: string;
  authToken: string;
  label?: string;
}

const connection = new Connection(SOLANA_RPC_URL, 'confirmed');

function base58FromMwaAddress(mwaAddress: string): string {
  return new PublicKey(Buffer.from(mwaAddress, 'base64')).toBase58();
}

/** Prompt the wallet to authorize this app; returns the first account. */
export async function connectWallet(): Promise<ConnectedWallet> {
  return transact(async (wallet: Web3MobileWallet) => {
    const result = await wallet.authorize({
      cluster: SOLANA_CLUSTER,
      identity: APP_IDENTITY,
    });
    const account = result.accounts[0];
    return {
      address: base58FromMwaAddress(account.address),
      mwaAddress: account.address,
      authToken: result.auth_token,
      label: account.label,
    };
  });
}

/** Forget the wallet authorization (local sign-out). */
export async function disconnectWallet(
  walletInfo: ConnectedWallet,
): Promise<void> {
  await transact(async (wallet: Web3MobileWallet) => {
    await wallet.deauthorize({auth_token: walletInfo.authToken});
  });
}

/** CAIP-2 chain identifier for the configured cluster (MWA 2.0 form). */
const SOLANA_CHAIN: Chain =
  SOLANA_CLUSTER === 'mainnet-beta'
    ? 'solana:mainnet'
    : `solana:${SOLANA_CLUSTER}`;

export interface SignMessageResult {
  /** The 64-byte Ed25519 signature, base64-encoded. */
  signature: string;
  /**
   * The wallet state from THIS session's authorize — the account that
   * actually signed, with its fresh auth token. Persist it wholesale:
   * it replaces whatever was stored before.
   */
  wallet: ConnectedWallet;
}

/**
 * Sign an arbitrary message with the connected wallet. LongTail Radar uses
 * this as a proof-of-ownership signature for watchlist backup/restore:
 * the user signs "LongTail Radar watchlist backup for <address>".
 *
 * The authorize inside the sign session is deliberately a FRESH,
 * interactive `authorize` (MWA 2.0 form, no stored auth_token):
 *
 * - The deprecated `reauthorize` RPC cannot be used: on legacy-protocol
 *   wallets its result is only a fresh auth_token (no accounts array),
 *   and the protocol library's v1 conversion of it drops the chain
 *   parameter. Reading `accounts[0]` off it throws before
 *   `sign_messages` is ever sent (round-1 bug: Phantom opened to its
 *   home screen, no prompt, "Signing cancelled in the wallet.").
 * - Reauthorizing silently with the stored auth_token (round-2 build)
 *   is spec-correct — proven end-to-end against Solana Mobile's
 *   reference wallet in the emulator — but Phantom still answered
 *   `sign_messages` with ERROR_NOT_SIGNED (-3, "sign request
 *   declined"). A silent reauthorization leaves Phantom-side approval
 *   state ambiguous (stale token scope, non-interactive grant), and a
 *   persisted token can also silently belong to a different account
 *   than the one the user believes is connected.
 * - A fresh interactive authorize removes both failure classes: the
 *   wallet shows its approval UI for the exact account that will sign,
 *   the returned account + token are guaranteed mutually consistent,
 *   and the sign request follows in the same session. The account is
 *   then re-derived from THIS session's result — preferring the stored
 *   account's address when the wallet returns it — never trusted from
 *   persisted state alone.
 */
export async function signMessage(
  walletInfo: ConnectedWallet,
  message: string,
): Promise<SignMessageResult> {
  // Buffer (polyfilled in index.js) — Hermes has no global TextEncoder.
  const encoded = Buffer.from(message, 'utf8');
  return transact(async (wallet: Web3MobileWallet) => {
    const result = await wallet.authorize({
      identity: APP_IDENTITY,
      chain: SOLANA_CHAIN,
    });
    const account =
      result.accounts.find(a => a.address === walletInfo.mwaAddress) ??
      result.accounts[0];
    if (!account) {
      throw new Error(
        'The wallet returned no account to sign with. Reconnect the wallet and try again.',
      );
    }
    const signed = await wallet.signMessages({
      addresses: [account.address],
      payloads: [encoded],
    });
    // MWA returns each signed payload as message bytes with the 64-byte
    // signature appended. Split the signature off when the shape matches.
    const signedPayload = signed[0];
    const signatureBytes =
      signedPayload.length === encoded.length + 64
        ? signedPayload.subarray(encoded.length)
        : signedPayload;
    return {
      signature: Buffer.from(signatureBytes).toString('base64'),
      wallet: {
        address: base58FromMwaAddress(account.address),
        mwaAddress: account.address,
        authToken: result.auth_token,
        label: account.label,
      },
    };
  });
}

/** Read-only SOL balance for any base58 address, in SOL units. */
export async function fetchSolBalance(address: string): Promise<number> {
  const lamports = await connection.getBalance(new PublicKey(address));
  return lamports / LAMPORTS_PER_SOL;
}

const decimalsCache = new Map<string, number>();

/**
 * Decimals of a Solana mint, read from the mint account itself via RPC
 * (parsed account data) — never assumed for arbitrary tokens, which is
 * what makes tokenized stocks and long-tail tokens safe to quote.
 * Wrapped SOL (9) and USDC (6) are the only fallbacks, used solely when
 * the RPC read fails.
 */
export async function fetchMintDecimals(mint: string): Promise<number> {
  const cached = decimalsCache.get(mint);
  if (cached != null) {
    return cached;
  }
  try {
    const info = await connection.getParsedAccountInfo(new PublicKey(mint));
    const data = info.value?.data as
      | {parsed?: {info?: {decimals?: number}}}
      | undefined;
    const decimals = data?.parsed?.info?.decimals;
    if (typeof decimals === 'number') {
      decimalsCache.set(mint, decimals);
      return decimals;
    }
  } catch {
    // Fall through to the well-known constants below.
  }
  const fallback = mint === SOL_MINT ? 9 : mint === USDC_MINT ? 6 : 9;
  decimalsCache.set(mint, fallback);
  return fallback;
}

/**
 * UI balance of one mint for a wallet: SOL via getBalance, SPL tokens
 * via parsed token accounts (summed across accounts of that mint).
 * Returns null when the read fails — the UI hides the balance then.
 */
export async function fetchTokenBalanceUi(
  walletAddress: string,
  mint: string,
): Promise<number | null> {
  try {
    const owner = new PublicKey(walletAddress);
    if (mint === SOL_MINT) {
      return (await connection.getBalance(owner)) / LAMPORTS_PER_SOL;
    }
    const res = await connection.getParsedTokenAccountsByOwner(owner, {
      mint: new PublicKey(mint),
    });
    let total = 0;
    for (const {account} of res.value) {
      const ui = (
        account.data as {parsed?: {info?: {tokenAmount?: {uiAmount?: number}}}}
      ).parsed?.info?.tokenAmount?.uiAmount;
      if (typeof ui === 'number') {
        total += ui;
      }
    }
    return total;
  } catch {
    return null;
  }
}

export interface MintAuthorities {
  mintAuthorityActive: boolean;
  freezeAuthorityActive: boolean;
}

/**
 * Whether a mint still has an active mint/freeze authority, read from
 * the parsed mint account. Null when the read fails (badge hidden).
 * This is the same on-chain check LongTail Scout runs server-side.
 */
export async function fetchMintAuthorities(
  mint: string,
): Promise<MintAuthorities | null> {
  try {
    const info = await connection.getParsedAccountInfo(new PublicKey(mint));
    const parsed = (
      info.value?.data as {
        parsed?: {
          info?: {
            mintAuthority?: string | null;
            freezeAuthority?: string | null;
          };
        };
      }
    )?.parsed;
    if (!parsed?.info) {
      return null;
    }
    return {
      mintAuthorityActive: parsed.info.mintAuthority != null,
      freezeAuthorityActive: parsed.info.freezeAuthority != null,
    };
  } catch {
    return null;
  }
}

export interface ExecuteSwapResult {
  /** On-chain transaction signature (base58). */
  signature: string;
  /** Wallet state from THIS session's authorize — persist it wholesale. */
  wallet: ConnectedWallet;
  /** Confirmation status reported by the RPC after sending. */
  confirmation: string;
}

/**
 * Sign and send a Jupiter-built swap transaction through the wallet.
 *
 * Uses the same session pattern that fixed sign-message: a FRESH
 * interactive `authorize` (MWA 2.0 form, no stored auth_token), then the
 * signing account is re-derived from that session's result. The wallet
 * renders the transaction for the user's own review and approval —
 * nothing is ever signed silently.
 *
 * `signAndSendTransactions` is the web3js-protocol library's API as
 * installed (audited in node_modules: it takes `transactions:
 * (Transaction|VersionedTransaction)[]` and returns signature strings).
 * After the wallet sends the transaction we ask the RPC to confirm it
 * against the blockhash inside the transaction itself.
 */
export async function executeSwap(
  walletInfo: ConnectedWallet,
  swapTransactionBase64: string,
  lastValidBlockHeight: number,
): Promise<ExecuteSwapResult> {
  const tx = VersionedTransaction.deserialize(
    Buffer.from(swapTransactionBase64, 'base64'),
  );
  const blockhash = tx.message.recentBlockhash;
  return transact(async (wallet: Web3MobileWallet) => {
    const result = await wallet.authorize({
      identity: APP_IDENTITY,
      chain: SOLANA_CHAIN,
    });
    const account =
      result.accounts.find(a => a.address === walletInfo.mwaAddress) ??
      result.accounts[0];
    if (!account) {
      throw new Error(
        'The wallet returned no account to swap with. Reconnect the wallet and try again.',
      );
    }
    const signatures = await wallet.signAndSendTransactions({
      transactions: [tx],
    });
    const signature = signatures[0];
    if (!signature) {
      throw new Error('The wallet did not return a transaction signature.');
    }
    let confirmation = 'sent';
    try {
      const conf = await connection.confirmTransaction(
        {signature, blockhash, lastValidBlockHeight},
        'confirmed',
      );
      confirmation = conf.value.err
        ? `failed on-chain: ${JSON.stringify(conf.value.err)}`
        : 'confirmed';
    } catch {
      // Sent but unconfirmed within the wait window — the signature is
      // the source of truth; the user can check it on Solscan.
      confirmation = 'sent (confirmation timed out)';
    }
    return {
      signature,
      confirmation,
      wallet: {
        address: base58FromMwaAddress(account.address),
        mwaAddress: account.address,
        authToken: result.auth_token,
        label: account.label,
      },
    };
  });
}
