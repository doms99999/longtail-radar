/**
 * Trade panel (Jupiter swap) for the token detail screen.
 *
 * Pairs the open token against SOL or USDC — which automatically covers
 * tokenized stocks (xStocks etc.): they are ordinary Solana mints, so
 * the same quote/swap flow trades them. Before any trade the panel
 * shows the live Jupiter quote, price impact, estimated AMM fees, the
 * CoinGecko reference price vs the quote-implied price (spread), and
 * the top pool liquidity already loaded on this screen — the brief's
 * tokenized-stocks idea: check "its price against its reference asset
 * and its liquidity before you trade".
 *
 * Quotes auto-refresh every 20s and are re-fetched immediately before
 * signing. Execution always goes through Mobile Wallet Adapter: the
 * wallet renders the transaction and only the user's approval signs
 * it. An empty/null transaction from Jupiter is rejected before any
 * wallet prompt.
 *
 * Endpoint note (verified live 2026-12-09): the legacy v6 host is dead;
 * `api.jup.ag/swap/v1` quote + swap-build both answer and the build was
 * proven end-to-end from the VM. Swap V2 /order was also evaluated: it
 * requires a funded taker before it returns a transaction, so its build
 * cannot be verified keyless — v1 is used, with the same
 * empty-transaction guard V2 demands.
 */
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  fetchQuote,
  fetchSwapTransaction,
  fromRawAmount,
  JupiterQuote,
  SOL_MINT,
  toRawAmount,
  USDC_MINT,
} from '../api/jupiter';
import {
  connectWallet,
  executeSwap,
  fetchMintAuthorities,
  fetchMintDecimals,
  fetchTokenBalanceUi,
  MintAuthorities,
} from '../api/solana';
import {useAppState} from '../store/AppContext';
import {DexPool} from '../types';
import {formatCompactUsd} from '../utils/format';

interface Props {
  /** Solana mint of the open token, or null when it has none. */
  tokenMint: string | null;
  tokenSymbol: string;
  pools: DexPool[];
  /** CoinGecko reference price (USD) of the open token, when known. */
  referencePriceUsd: number | null;
}

type CounterKey = 'SOL' | 'USDC';

const COUNTERS: Record<
  CounterKey,
  {mint: string; symbol: string; decimals: number}
> = {
  SOL: {mint: SOL_MINT, symbol: 'SOL', decimals: 9},
  USDC: {mint: USDC_MINT, symbol: 'USDC', decimals: 6},
};

const SLIPPAGES = [
  {label: '0.5%', bps: 50},
  {label: '1%', bps: 100},
  {label: '2%', bps: 200},
];

const QUOTE_REFRESH_MS = 20_000;
const SOL_RESERVE = 0.01; // kept back for network fees when paying SOL

export default function SwapPanel({
  tokenMint,
  tokenSymbol,
  pools,
  referencePriceUsd,
}: Props) {
  const {wallet, setWallet} = useAppState();
  const [counter, setCounter] = useState<CounterKey>('SOL');
  const [buying, setBuying] = useState(true); // true: counter -> token
  const [amount, setAmount] = useState('');
  const [slippageBps, setSlippageBps] = useState(50);
  const [customSlippage, setCustomSlippage] = useState<string | null>(null);
  const [tokenDecimals, setTokenDecimals] = useState<number | null>(null);
  const [authorities, setAuthorities] = useState<MintAuthorities | null>(null);
  const [payBalance, setPayBalance] = useState<number | null>(null);
  const [quote, setQuote] = useState<JupiterQuote | null>(null);
  const [quoteState, setQuoteState] = useState<
    'idle' | 'loading' | 'ok' | 'error'
  >('idle');
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [lastSignature, setLastSignature] = useState<string | null>(null);
  const [solPriceUsd, setSolPriceUsd] = useState<number | null>(null);
  const quoteSeq = useRef(0);

  const counterInfo = COUNTERS[counter];
  const payMint = buying ? counterInfo.mint : tokenMint;
  const paySymbol = buying ? counterInfo.symbol : tokenSymbol;
  const payDecimals = buying ? counterInfo.decimals : tokenDecimals;
  const receiveMint = buying ? tokenMint : counterInfo.mint;
  const receiveSymbol = buying ? tokenSymbol : counterInfo.symbol;
  const receiveDecimals = buying ? tokenDecimals : counterInfo.decimals;

  // SOL/USD from Jupiter itself (1 SOL -> USDC quote), used to express
  // SOL-denominated quotes as an implied USD token price. Fails silently:
  // the reference-price context is an extra, never a blocker for trading.
  useEffect(() => {
    fetchQuote(SOL_MINT, USDC_MINT, '1000000000', 50)
      .then(q => setSolPriceUsd(Number(q.outAmount) / 1e6))
      .catch(() => setSolPriceUsd(null));
  }, []);

  // The open token can itself be SOL or USDC; never offer a self-pair.
  const counterOptions = useMemo(
    () =>
      (Object.keys(COUNTERS) as CounterKey[]).filter(
        k => COUNTERS[k].mint !== tokenMint,
      ),
    [tokenMint],
  );

  useEffect(() => {
    if (!counterOptions.includes(counter)) {
      setCounter(counterOptions[0] ?? 'SOL');
    }
  }, [counterOptions, counter]);

  // Decimals + authority flags come from the mint account on-chain.
  useEffect(() => {
    setTokenDecimals(null);
    setAuthorities(null);
    if (tokenMint) {
      fetchMintDecimals(tokenMint)
        .then(setTokenDecimals)
        .catch(() => setTokenDecimals(9));
      fetchMintAuthorities(tokenMint).then(setAuthorities);
    }
  }, [tokenMint]);

  // Pay-asset balance for the connected wallet (drives MAX/50%/25%).
  useEffect(() => {
    setPayBalance(null);
    if (wallet && payMint) {
      fetchTokenBalanceUi(wallet.address, payMint).then(setPayBalance);
    }
  }, [wallet, payMint]);

  const amountRaw = useMemo(
    () =>
      payDecimals != null && amount.length > 0
        ? toRawAmount(amount, payDecimals)
        : null,
    [amount, payDecimals],
  );

  const loadQuote = useCallback(async () => {
    if (!tokenMint || !payMint || !receiveMint || !amountRaw) {
      return null;
    }
    const seq = ++quoteSeq.current;
    setQuoteState('loading');
    try {
      const q = await fetchQuote(payMint, receiveMint, amountRaw, slippageBps);
      if (quoteSeq.current !== seq) {
        return null;
      }
      setQuote(q);
      setQuoteState('ok');
      setQuoteError(null);
      return q;
    } catch (e) {
      if (quoteSeq.current !== seq) {
        return null;
      }
      setQuote(null);
      setQuoteState('error');
      setQuoteError(
        e instanceof Error ? e.message : 'Could not fetch a Jupiter quote.',
      );
      return null;
    }
  }, [tokenMint, payMint, receiveMint, amountRaw, slippageBps]);

  // Debounced quote on input change…
  useEffect(() => {
    if (!amountRaw) {
      setQuote(null);
      setQuoteState('idle');
      setQuoteError(null);
      return;
    }
    const timer = setTimeout(loadQuote, 600);
    return () => clearTimeout(timer);
  }, [amountRaw, loadQuote]);

  // …and an auto-refresh every 20s while a quote is on screen.
  useEffect(() => {
    if (!amountRaw) {
      return;
    }
    const id = setInterval(loadQuote, QUOTE_REFRESH_MS);
    return () => clearInterval(id);
  }, [amountRaw, loadQuote]);

  if (!tokenMint) {
    return (
      <>
        <Text style={styles.section}>Trade</Text>
        <Text style={styles.note}>
          Swap is unavailable for this token: CoinGecko lists no Solana mint
          for it, so it cannot be traded on Solana.
        </Text>
      </>
    );
  }

  const topPoolLiquidity =
    pools.length > 0
      ? Math.max(...pools.map(p => Number(p.attributes.reserve_in_usd ?? 0)))
      : null;

  const impactPct = quote ? Number(quote.priceImpactPct) * 100 : null;
  const impactColor =
    impactPct == null
      ? '#8a8f98'
      : impactPct < 1
        ? '#14f195'
        : impactPct < 5
          ? '#f5c542'
          : '#ea3943';

  // Implied USD price of the token from the live quote itself, compared
  // with the CoinGecko reference price — hidden gracefully when any
  // input is unavailable.
  const counterUsd = counter === 'USDC' ? 1 : solPriceUsd;
  const impliedUsd =
    quote && payDecimals != null && receiveDecimals != null && counterUsd
      ? (() => {
          const payAmt = Number(quote.inAmount) / 10 ** payDecimals;
          const recvAmt = Number(quote.outAmount) / 10 ** receiveDecimals;
          if (payAmt <= 0 || recvAmt <= 0) {
            return null;
          }
          return buying
            ? (payAmt * counterUsd) / recvAmt
            : (recvAmt * counterUsd) / payAmt;
        })()
      : null;
  const spreadPct =
    impliedUsd != null && referencePriceUsd
      ? ((impliedUsd - referencePriceUsd) / referencePriceUsd) * 100
      : null;

  // Estimated AMM fees, summed from the quote's route plan (input units).
  const estFee =
    quote && payDecimals != null
      ? quote.routePlan.reduce(
          (sum, r) => sum + Number(r.swapInfo.feeAmount || 0),
          0,
        ) /
        10 ** payDecimals
      : null;

  const overBalance =
    payBalance != null && amountRaw != null && payDecimals != null
      ? Number(amount) > payBalance
      : false;

  const setAmountFraction = (fraction: number) => {
    if (payBalance == null || payDecimals == null) {
      return;
    }
    let usable = payBalance * fraction;
    if (payMint === SOL_MINT) {
      usable = Math.max(0, usable - (fraction === 1 ? SOL_RESERVE : 0));
    }
    if (usable <= 0) {
      setAmount('');
      return;
    }
    const raw = toRawAmount(usable.toFixed(payDecimals), payDecimals);
    setAmount(raw ? fromRawAmount(raw, payDecimals) : '');
  };

  const doSwap = async (freshQuote: JupiterQuote) => {
    if (!wallet) {
      return;
    }
    setBusy(true);
    try {
      const build = await fetchSwapTransaction(freshQuote, wallet.address);
      if (!build.swapTransaction) {
        // Never prompt the wallet with an empty transaction.
        throw new Error(
          'Jupiter returned an empty swap transaction — swap aborted before signing. Try again.',
        );
      }
      const result = await executeSwap(
        wallet,
        build.swapTransaction,
        build.lastValidBlockHeight,
      );
      setWallet(result.wallet);
      setLastSignature(result.signature);
      setStatus(
        result.confirmation.startsWith('failed')
          ? `Swap sent but ${result.confirmation}. Check the transaction on Solscan.`
          : `Swap ${result.confirmation}. Signature below — tap to view on Solscan.`,
      );
    } catch (e) {
      const detail = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
      console.warn('LongTail Radar: swap failed:', e);
      const code = (e as {code?: unknown})?.code;
      const hint =
        code === -3 || detail.includes('-3/')
          ? ' The wallet declined to sign — approve the prompt in the wallet, and make sure the connected account is a normal account (Ledger and watch-only accounts cannot sign transactions).'
          : '';
      setStatus(`Swap failed — ${detail}.${hint}`);
    } finally {
      setBusy(false);
    }
  };

  const onSwapPress = async () => {
    setStatus(null);
    setLastSignature(null);
    if (!wallet) {
      // No wallet yet: the same button connects first (MWA authorize).
      setBusy(true);
      try {
        const w = await connectWallet();
        setWallet(w);
        setStatus('Wallet connected. Review the quote, then tap Swap to trade.');
      } catch {
        setStatus(
          'Connection cancelled or no Mobile Wallet Adapter wallet found. On Seeker, the built-in wallet answers automatically.',
        );
      } finally {
        setBusy(false);
      }
      return;
    }
    // Mandatory re-quote immediately before signing: prices move.
    const fresh = await loadQuote();
    if (!fresh) {
      setStatus('Could not refresh the quote — swap not executed.');
      return;
    }
    const freshImpact = Number(fresh.priceImpactPct) * 100;
    if (freshImpact > 5) {
      Alert.alert(
        'High price impact',
        `This swap's price impact is ${freshImpact.toFixed(2)}% — you may receive much less than the reference price. Continue?`,
        [
          {text: 'Cancel', style: 'cancel'},
          {text: 'Continue', onPress: () => doSwap(fresh)},
        ],
      );
      return;
    }
    await doSwap(fresh);
  };

  const swapDisabled = busy || (wallet != null && quoteState !== 'ok');

  return (
    <>
      <Text style={styles.section}>Trade on Solana (Jupiter)</Text>
      <View style={styles.card}>
        <View style={styles.row}>
          {counterOptions.map(k => (
            <TouchableOpacity
              key={k}
              onPress={() => setCounter(k)}
              style={[styles.chip, counter === k && styles.chipActive]}>
              <Text
                style={[
                  styles.chipText,
                  counter === k && styles.chipTextActive,
                ]}>
                {tokenSymbol} / {COUNTERS[k].symbol}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {(authorities?.mintAuthorityActive ||
          authorities?.freezeAuthorityActive) && (
          <Text style={styles.warnBadge}>
            ⚠{' '}
            {[
              authorities.mintAuthorityActive ? 'Mint authority active' : null,
              authorities.freezeAuthorityActive
                ? 'Freeze authority active'
                : null,
            ]
              .filter(Boolean)
              .join(' · ')}{' '}
            — the issuer retains control over this token.
          </Text>
        )}

        <Text style={styles.label}>You pay ({paySymbol})</Text>
        <View style={styles.payRow}>
          <TextInput
            style={styles.amountInput}
            value={amount}
            onChangeText={setAmount}
            placeholder="0.0"
            placeholderTextColor="#5a5f68"
            keyboardType="decimal-pad"
          />
          <TouchableOpacity
            style={styles.flipBtn}
            onPress={() => setBuying(b => !b)}>
            <Text style={styles.flipText}>⇅ Swap direction</Text>
          </TouchableOpacity>
        </View>

        {wallet && payBalance != null && (
          <View style={styles.rowSpaced}>
            <Text style={styles.note}>
              Balance: {payBalance.toFixed(payDecimals ?? 4)} {paySymbol}
              {payMint === SOL_MINT ? ` (MAX keeps ${SOL_RESERVE} SOL for fees)` : ''}
            </Text>
            <View style={styles.row}>
              {[
                {label: '25%', f: 0.25},
                {label: '50%', f: 0.5},
                {label: 'MAX', f: 1},
              ].map(b => (
                <TouchableOpacity
                  key={b.label}
                  style={styles.chip}
                  onPress={() => setAmountFraction(b.f)}>
                  <Text style={styles.chipText}>{b.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}
        {overBalance && (
          <Text style={styles.errorText}>
            Amount exceeds your {paySymbol} balance — the wallet will reject
            this swap.
          </Text>
        )}

        {buying && counter === 'SOL' && (
          <View style={[styles.row, styles.quickRow]}>
            {[0.1, 0.5, 1].map(v => (
              <TouchableOpacity
                key={v}
                style={styles.chip}
                onPress={() => setAmount(String(v))}>
                <Text style={styles.chipText}>Buy {v} SOL</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {topPoolLiquidity != null && (
          <Text style={styles.note}>
            Top pool liquidity (CoinGecko): {formatCompactUsd(topPoolLiquidity)}{' '}
            — thin pools mean bigger price impact.
          </Text>
        )}

        {quoteState === 'loading' && (
          <Text style={styles.note}>Fetching live Jupiter quote…</Text>
        )}
        {quoteState === 'error' && (
          <Text style={styles.errorText}>{quoteError}</Text>
        )}
        {quoteState === 'ok' && quote && receiveDecimals != null && (
          <View style={styles.quoteBox}>
            <Text style={styles.quoteMain}>
              You receive ≈ {fromRawAmount(quote.outAmount, receiveDecimals)}{' '}
              {receiveSymbol}
            </Text>
            <Text style={styles.quoteSub}>
              Rate: 1 {paySymbol} ≈{' '}
              {payDecimals != null
                ? (
                    Number(quote.outAmount) /
                    10 ** receiveDecimals /
                    (Number(quote.inAmount) / 10 ** payDecimals)
                  ).toPrecision(6)
                : '—'}{' '}
              {receiveSymbol}
            </Text>
            <Text style={styles.quoteSub}>
              Minimum received:{' '}
              {fromRawAmount(quote.otherAmountThreshold, receiveDecimals)}{' '}
              {receiveSymbol}
            </Text>
            <Text style={[styles.quoteSub, {color: impactColor}]}>
              Price impact: {impactPct != null ? impactPct.toFixed(2) : '—'}%
              {impactPct != null && impactPct > 5
                ? ' — very high, extra confirmation required'
                : impactPct != null && impactPct > 1
                  ? ' — elevated'
                  : ''}
            </Text>
            {impliedUsd != null && referencePriceUsd != null && (
              <Text style={styles.quoteSub}>
                Reference (CoinGecko): ${referencePriceUsd.toPrecision(6)} ·
                Jupiter implied: ${impliedUsd.toPrecision(6)}
                {spreadPct != null
                  ? ` · Δ ${spreadPct >= 0 ? '+' : ''}${spreadPct.toFixed(2)}%`
                  : ''}
              </Text>
            )}
            {estFee != null && estFee > 0 && (
              <Text style={styles.quoteSub}>
                Est. AMM fees: {estFee.toPrecision(4)} {paySymbol} · network fee
                is shown in your wallet before signing
              </Text>
            )}
            {quote.routePlan.length > 0 && (
              <Text style={styles.quoteSub}>
                Route:{' '}
                {quote.routePlan
                  .map(r => r.swapInfo.label ?? 'AMM')
                  .filter((v, i, a) => a.indexOf(v) === i)
                  .join(' → ')}
              </Text>
            )}
          </View>
        )}

        <Text style={styles.label}>Slippage tolerance</Text>
        <View style={styles.row}>
          {SLIPPAGES.map(s => (
            <TouchableOpacity
              key={s.bps}
              onPress={() => {
                setCustomSlippage(null);
                setSlippageBps(s.bps);
              }}
              style={[
                styles.chip,
                customSlippage == null &&
                  slippageBps === s.bps &&
                  styles.chipActive,
              ]}>
              <Text
                style={[
                  styles.chipText,
                  customSlippage == null &&
                    slippageBps === s.bps &&
                    styles.chipTextActive,
                ]}>
                {s.label}
              </Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            onPress={() => setCustomSlippage('')}
            style={[styles.chip, customSlippage != null && styles.chipActive]}>
            <Text
              style={[
                styles.chipText,
                customSlippage != null && styles.chipTextActive,
              ]}>
              Custom
            </Text>
          </TouchableOpacity>
          {customSlippage != null && (
            <TextInput
              style={styles.slipInput}
              value={customSlippage}
              onChangeText={v => {
                setCustomSlippage(v);
                const pct = Number(v.replace(',', '.'));
                if (pct > 0 && pct <= 50) {
                  setSlippageBps(Math.round(pct * 100));
                }
              }}
              placeholder="%"
              placeholderTextColor="#5a5f68"
              keyboardType="decimal-pad"
            />
          )}
        </View>

        <TouchableOpacity
          style={[styles.swapBtn, swapDisabled && styles.swapBtnDisabled]}
          onPress={onSwapPress}
          disabled={swapDisabled}>
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.swapBtnText}>
              {wallet
                ? `Swap ${paySymbol} → ${receiveSymbol}`
                : 'Connect wallet to swap'}
            </Text>
          )}
        </TouchableOpacity>

        {lastSignature && (
          <TouchableOpacity
            onPress={() =>
              Linking.openURL(`https://solscan.io/tx/${lastSignature}`)
            }>
            <Text style={styles.solscan}>
              {lastSignature.slice(0, 20)}… — view on Solscan ↗
            </Text>
          </TouchableOpacity>
        )}
        {status && <Text style={styles.status}>{status}</Text>}
        <Text style={styles.disclaimer}>
          Quotes via Jupiter · Data by CoinGecko. Always review in your wallet
          before signing.
        </Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  section: {
    color: '#f2f3f5',
    fontSize: 16,
    fontWeight: '700',
    marginTop: 22,
    marginBottom: 8,
  },
  card: {
    backgroundColor: '#1b1e24',
    borderRadius: 12,
    padding: 14,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  rowSpaced: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    gap: 8,
    flexWrap: 'wrap',
  },
  quickRow: {
    marginTop: 10,
  },
  chip: {
    borderRadius: 14,
    paddingVertical: 5,
    paddingHorizontal: 12,
    backgroundColor: '#0d0f12',
    borderWidth: 1,
    borderColor: '#3a3f47',
  },
  chipActive: {
    backgroundColor: '#9945ff',
    borderColor: '#9945ff',
  },
  chipText: {
    color: '#8a8f98',
    fontSize: 12,
    fontWeight: '700',
  },
  chipTextActive: {
    color: '#ffffff',
  },
  label: {
    color: '#8a8f98',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 14,
    marginBottom: 6,
  },
  payRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  amountInput: {
    flex: 1,
    backgroundColor: '#0d0f12',
    borderWidth: 1,
    borderColor: '#3a3f47',
    borderRadius: 10,
    color: '#f2f3f5',
    fontSize: 18,
    fontWeight: '700',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  slipInput: {
    backgroundColor: '#0d0f12',
    borderWidth: 1,
    borderColor: '#3a3f47',
    borderRadius: 14,
    color: '#f2f3f5',
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 4,
    minWidth: 56,
  },
  flipBtn: {
    borderWidth: 1,
    borderColor: '#3a3f47',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 10,
  },
  flipText: {
    color: '#f2f3f5',
    fontSize: 12,
    fontWeight: '600',
  },
  note: {
    color: '#8a8f98',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 10,
  },
  warnBadge: {
    color: '#f5c542',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 10,
    fontWeight: '600',
  },
  errorText: {
    color: '#ea3943',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 10,
  },
  quoteBox: {
    backgroundColor: '#0d0f12',
    borderRadius: 10,
    padding: 12,
    marginTop: 12,
  },
  quoteMain: {
    color: '#14f195',
    fontSize: 15,
    fontWeight: '800',
  },
  quoteSub: {
    color: '#c6c9cf',
    fontSize: 12,
    marginTop: 4,
  },
  swapBtn: {
    backgroundColor: '#9945ff',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 16,
  },
  swapBtnDisabled: {
    opacity: 0.45,
  },
  swapBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  solscan: {
    color: '#9945ff',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 12,
  },
  status: {
    color: '#c6c9cf',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 10,
  },
  disclaimer: {
    color: '#5a5f68',
    fontSize: 11,
    lineHeight: 15,
    marginTop: 12,
  },
});
