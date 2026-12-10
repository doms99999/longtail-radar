import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  connectWallet,
  disconnectWallet,
  fetchSolBalance,
  signMessage,
} from '../api/solana';
import {useAppState} from '../store/AppContext';
import {shortAddress} from '../utils/format';

export default function WalletScreen() {
  const {wallet, setWallet} = useAppState();
  const [balance, setBalance] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [signature, setSignature] = useState<string | null>(null);

  const refreshBalance = useCallback(async () => {
    if (!wallet) {
      setBalance(null);
      return;
    }
    try {
      setBalance(await fetchSolBalance(wallet.address));
    } catch {
      setBalance(null);
    }
  }, [wallet]);

  useEffect(() => {
    refreshBalance();
  }, [refreshBalance]);

  const onConnect = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const w = await connectWallet();
      setWallet(w);
      setStatus('Wallet connected via Mobile Wallet Adapter.');
    } catch {
      setStatus(
        'Connection cancelled or no Mobile Wallet Adapter wallet found. On Seeker, the built-in wallet answers automatically.',
      );
    } finally {
      setBusy(false);
    }
  };

  const onDisconnect = async () => {
    if (!wallet) {
      return;
    }
    setBusy(true);
    try {
      await disconnectWallet(wallet);
    } catch {
      // Local sign-out still applies if the wallet app does not answer.
    } finally {
      setWallet(null);
      setSignature(null);
      setStatus('Disconnected.');
      setBusy(false);
    }
  };

  const onSign = async () => {
    if (!wallet) {
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      const message = `LongTail Radar watchlist backup for ${wallet.address} at ${new Date().toISOString()}`;
      const {signature: sig, wallet: freshWallet} = await signMessage(
        wallet,
        message,
      );
      // The sign session re-authorized interactively; persist the wallet
      // state from that session (account that actually signed + fresh
      // token) so stored state can never drift from the wallet's truth.
      setWallet(freshWallet);
      setSignature(sig);
      setStatus(
        'Message signed. This signature proves wallet ownership and can verify a watchlist backup — no transaction, no funds moved.',
      );
    } catch (e) {
      // Surface the real error (name + message, incl. the wallet's JSON-RPC
      // error) instead of a blanket "cancelled" — a silent catch-all is what
      // hid the reauthorize defect in the previous build.
      const detail = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
      console.warn('LongTail Radar: sign failed:', e);
      // ERROR_NOT_SIGNED (-3): the wallet itself refused a well-formed
      // request. The usual causes live on the wallet side — the prompt
      // was not approved, or the account cannot sign (e.g. a Ledger or
      // watch-only account selected in the wallet).
      const code = (e as {code?: unknown})?.code;
      const hint =
        code === -3 || detail.includes('-3/')
          ? ' The wallet declined to sign — approve the prompt in the wallet, and make sure the connected account is a normal account (Ledger and watch-only accounts cannot sign messages).'
          : '';
      setStatus(`Signing failed — ${detail}.${hint}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.title}>Wallet</Text>
      <Text style={styles.subtitle}>
        Connect the Seeker wallet with Solana Mobile Wallet Adapter. Browsing
        stays read-only; the Trade panel on a token page can build a Jupiter
        swap, but only you can review, approve and sign it in your wallet.
      </Text>

      {!wallet ? (
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={onConnect}
          disabled={busy}>
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.primaryBtnText}>Connect wallet</Text>
          )}
        </TouchableOpacity>
      ) : (
        <View>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Connected address</Text>
            <Text style={styles.address}>{wallet.address}</Text>
            <Text style={styles.cardLabel}>
              {shortAddress(wallet.address)}
              {wallet.label ? ` · ${wallet.label}` : ''}
            </Text>
            <Text style={styles.balance}>
              {balance != null ? `${balance.toFixed(4)} SOL` : 'Loading balance…'}
            </Text>
            <Text style={styles.cardLabel}>
              Balance read live from Solana RPC.
            </Text>
          </View>

          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={onSign}
            disabled={busy}>
            {busy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryBtnText}>
                Sign watchlist backup message
              </Text>
            )}
          </TouchableOpacity>

          {signature && (
            <View style={styles.card}>
              <Text style={styles.cardLabel}>Last signature (base64)</Text>
              <Text style={styles.signature}>{signature}</Text>
            </View>
          )}

          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={onDisconnect}
            disabled={busy}>
            <Text style={styles.secondaryBtnText}>Disconnect</Text>
          </TouchableOpacity>
        </View>
      )}

      {status && <Text style={styles.status}>{status}</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#060a11',
    paddingHorizontal: 16,
  },
  title: {
    color: '#f2f3f5',
    fontSize: 22,
    fontWeight: '800',
    paddingTop: 18,
  },
  subtitle: {
    color: '#8a8f98',
    fontSize: 13,
    marginTop: 4,
    lineHeight: 19,
  },
  primaryBtn: {
    backgroundColor: '#2f81f7',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: '#2b3646',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 12,
  },
  secondaryBtnText: {
    color: '#f2f3f5',
    fontSize: 14,
    fontWeight: '600',
  },
  card: {
    backgroundColor: '#11161f',
    borderRadius: 12,
    padding: 14,
    marginTop: 18,
  },
  cardLabel: {
    color: '#8a8f98',
    fontSize: 12,
    marginTop: 4,
  },
  address: {
    color: '#f2f3f5',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 4,
  },
  balance: {
    color: '#2f81f7',
    fontSize: 22,
    fontWeight: '800',
    marginTop: 12,
  },
  signature: {
    color: '#c6c9cf',
    fontSize: 11,
    marginTop: 4,
  },
  status: {
    color: '#c6c9cf',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 16,
  },
});
