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
import {Connection, LAMPORTS_PER_SOL, PublicKey} from '@solana/web3.js';
import {APP_IDENTITY, SOLANA_CLUSTER, SOLANA_RPC_URL} from '../config';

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
  /** Fresh auth token issued by the reauthorization — persist it. */
  authToken: string;
}

/**
 * Sign an arbitrary message with the connected wallet. LongTail Radar uses
 * this as a proof-of-ownership signature for watchlist backup/restore:
 * the user signs "LongTail Radar watchlist backup for <address>".
 *
 * Reauthorization deliberately uses the MWA 2.0 form of `authorize`
 * (the stored auth_token passed back to `authorize`), NOT the deprecated
 * `reauthorize` method. On legacy-protocol wallets the `reauthorize` RPC
 * result is only a fresh auth_token — it carries no accounts array — and
 * the protocol library's v1 conversion of `reauthorize` also drops the
 * chain parameter. Reading `accounts[0]` off a reauthorize result throws
 * before `sign_messages` is ever sent, which is exactly how the sign flow
 * died on real wallets while connect (plain `authorize`) worked.
 * `authorize` with an auth_token returns the full AuthorizationResult
 * (accounts + fresh token) on both protocol versions.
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
      auth_token: walletInfo.authToken,
    });
    const account =
      result.accounts.find(a => a.address === walletInfo.mwaAddress) ??
      result.accounts[0];
    const signed = await wallet.signMessages({
      addresses: [account?.address ?? walletInfo.mwaAddress],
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
      authToken: result.auth_token,
    };
  });
}

/** Read-only SOL balance for any base58 address, in SOL units. */
export async function fetchSolBalance(address: string): Promise<number> {
  const lamports = await connection.getBalance(new PublicKey(address));
  return lamports / LAMPORTS_PER_SOL;
}
