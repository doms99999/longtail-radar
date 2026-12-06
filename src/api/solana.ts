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

/**
 * Sign an arbitrary message with the connected wallet. LongTail Radar uses
 * this as a proof-of-ownership signature for watchlist backup/restore:
 * the user signs "LongTail Radar watchlist backup for <address>".
 * Returns the signature as base64.
 */
export async function signMessage(
  walletInfo: ConnectedWallet,
  message: string,
): Promise<string> {
  // Buffer (polyfilled in index.js) — Hermes has no global TextEncoder.
  const encoded = Buffer.from(message, 'utf8');
  return transact(async (wallet: Web3MobileWallet) => {
    const result = await wallet.reauthorize({
      auth_token: walletInfo.authToken,
      identity: APP_IDENTITY,
    });
    const signed = await wallet.signMessages({
      addresses: [result.accounts[0].address],
      payloads: [encoded],
    });
    return Buffer.from(signed[0]).toString('base64');
  });
}

/** Read-only SOL balance for any base58 address, in SOL units. */
export async function fetchSolBalance(address: string): Promise<number> {
  const lamports = await connection.getBalance(new PublicKey(address));
  return lamports / LAMPORTS_PER_SOL;
}
