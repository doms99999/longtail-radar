import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  fetchPriceHistory,
  fetchSolanaPools,
  fetchTokenDetail,
  solanaAddressOf,
} from '../api/coingecko';
import Attribution from '../components/Attribution';
import PriceChart from '../components/PriceChart';
import SwapPanel from '../components/SwapPanel';
import {useAppState} from '../store/AppContext';
import {DexPool, PricePoint, TokenDetail} from '../types';
import {
  formatCompactUsd,
  formatPct,
  formatUsd,
  pctColor,
  shortAddress,
} from '../utils/format';

interface Props {
  tokenId: string;
  onBack: () => void;
}

const RANGES = [
  {label: '24H', days: 1},
  {label: '7D', days: 7},
  {label: '30D', days: 30},
  {label: '90D', days: 90},
];

const LIVE_REFRESH_MS = 30_000;
const FLASH_MS = 600;

function formatClock(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export default function TokenDetailScreen({tokenId, onBack}: Props) {
  const {isWatched, toggleWatchlist} = useAppState();
  const [detail, setDetail] = useState<TokenDetail | null>(null);
  const [history, setHistory] = useState<PricePoint[]>([]);
  const [pools, setPools] = useState<DexPool[]>([]);
  const [solanaAddress, setSolanaAddress] = useState<string | null>(null);
  const [days, setDays] = useState(7);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [flash, setFlash] = useState<'up' | 'down' | null>(null);

  // Refs so the 30s interval always sees the latest price/range without
  // being torn down and recreated on every render or range switch.
  const detailRef = useRef<TokenDetail | null>(null);
  const daysRef = useRef(days);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    detailRef.current = detail;
  }, [detail]);

  useEffect(() => {
    daysRef.current = days;
  }, [days]);

  const loadDetail = useCallback(async () => {
    try {
      setError(null);
      const d = await fetchTokenDetail(tokenId);
      setDetail(d);
      setLastUpdated(new Date());
      const addr = solanaAddressOf(d);
      setSolanaAddress(addr);
      if (addr) {
        fetchSolanaPools(addr)
          .then(setPools)
          .catch(() => setPools([]));
      }
    } catch {
      setError('Could not load this token from CoinGecko.');
    } finally {
      setLoading(false);
    }
  }, [tokenId]);

  const loadHistory = useCallback(async () => {
    try {
      setHistory(await fetchPriceHistory(tokenId, days));
    } catch {
      setHistory([]);
    }
  }, [tokenId, days]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  /**
   * Live refresh: refetch this coin's market data and the chart series for
   * the currently selected range, in place — existing data stays on screen
   * (no spinner reset), and a failed refetch (429/network) silently keeps
   * the old data while the interval keeps running.
   */
  const refreshLive = useCallback(async () => {
    try {
      const [d, h] = await Promise.all([
        fetchTokenDetail(tokenId),
        fetchPriceHistory(tokenId, daysRef.current),
      ]);
      const prev = detailRef.current?.market_data.current_price.usd;
      const next = d.market_data.current_price.usd;
      setDetail(d);
      setHistory(h);
      setLastUpdated(new Date());
      if (prev != null && next !== prev) {
        setFlash(next > prev ? 'up' : 'down');
        if (flashTimer.current) {
          clearTimeout(flashTimer.current);
        }
        flashTimer.current = setTimeout(() => setFlash(null), FLASH_MS);
      }
    } catch {
      // Silent: keep showing the previous data.
    }
  }, [tokenId]);

  const loaded = detail != null;
  useEffect(() => {
    if (!loaded) {
      return;
    }
    // This screen is only mounted while a token is open (leaving it
    // unmounts), so mount/unmount is the focus lifecycle here. Only this
    // one coin is polled — rate-limit safe on the free/demo tier.
    const id = setInterval(refreshLive, LIVE_REFRESH_MS);
    return () => clearInterval(id);
  }, [loaded, refreshLive]);

  useEffect(
    () => () => {
      if (flashTimer.current) {
        clearTimeout(flashTimer.current);
      }
    },
    [],
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#2f81f7" />
      </View>
    );
  }

  if (!detail) {
    return (
      <View style={styles.container}>
        <TouchableOpacity onPress={onBack} style={styles.back}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.error}>{error ?? 'Token not found.'}</Text>
      </View>
    );
  }

  const md = detail.market_data;
  const watched = isWatched(detail.id);

  return (
    <ScrollView style={styles.container}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={onBack} style={styles.back}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => toggleWatchlist(detail.id)}
          style={[styles.watchBtn, watched && styles.watchBtnActive]}>
          <Text style={styles.watchBtnText}>
            {watched ? '★ Watching' : '☆ Watch'}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.header}>
        {detail.image?.large ? (
          <Image source={{uri: detail.image.large}} style={styles.logo} />
        ) : null}
        <View>
          <Text style={styles.name}>{detail.name}</Text>
          <Text style={styles.symbol}>{detail.symbol.toUpperCase()}</Text>
        </View>
      </View>

      <Text
        style={[
          styles.price,
          flash === 'up' && styles.priceUp,
          flash === 'down' && styles.priceDown,
        ]}>
        {formatUsd(md.current_price.usd)}
      </Text>
      {lastUpdated && (
        <Text style={styles.liveCaption}>
          LIVE · updated {formatClock(lastUpdated)}
        </Text>
      )}
      <Text style={styles.change}>
        <Text style={{color: pctColor(md.price_change_percentage_24h)}}>
          {formatPct(md.price_change_percentage_24h)} today
        </Text>
        {' · '}
        <Text style={{color: pctColor(md.price_change_percentage_7d)}}>
          {formatPct(md.price_change_percentage_7d)} 7d
        </Text>
        {' · '}
        <Text style={{color: pctColor(md.price_change_percentage_30d)}}>
          {formatPct(md.price_change_percentage_30d)} 30d
        </Text>
      </Text>

      <View style={styles.rangeRow}>
        {RANGES.map(r => (
          <TouchableOpacity
            key={r.days}
            onPress={() => setDays(r.days)}
            style={[styles.rangeBtn, days === r.days && styles.rangeBtnActive]}>
            <Text
              style={[
                styles.rangeText,
                days === r.days && styles.rangeTextActive,
              ]}>
              {r.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      <PriceChart data={history} />

      <Text style={styles.section}>Key stats</Text>
      <Stat label="Market cap" value={formatCompactUsd(md.market_cap.usd)} />
      <Stat label="24h volume" value={formatCompactUsd(md.total_volume.usd)} />
      <Stat
        label="Circulating supply"
        value={
          md.circulating_supply != null
            ? `${Intl.NumberFormat('en-US', {maximumFractionDigits: 0}).format(md.circulating_supply)} ${detail.symbol.toUpperCase()}`
            : '—'
        }
      />
      <Stat label="All-time high" value={formatUsd(md.ath.usd)} />
      <Stat label="All-time low" value={formatUsd(md.atl.usd)} />
      {solanaAddress && (
        <Stat label="Solana mint" value={shortAddress(solanaAddress)} />
      )}

      <SwapPanel
        tokenMint={solanaAddress}
        tokenSymbol={detail.symbol.toUpperCase()}
        pools={pools}
        referencePriceUsd={md.current_price.usd ?? null}
      />

      {pools.length > 0 && (
        <>
          <Text style={styles.section}>Top Solana DEX pools (CoinGecko onchain)</Text>
          {pools.map(p => (
            <View key={p.id} style={styles.pool}>
              <Text style={styles.poolName}>{p.attributes.name}</Text>
              <Text style={styles.poolSub}>
                Liquidity {formatCompactUsd(Number(p.attributes.reserve_in_usd ?? 0))} ·
                24h vol{' '}
                {formatCompactUsd(Number(p.attributes.volume_usd.h24 ?? 0))}
                {p.relationships?.dex?.data?.id
                  ? ` · ${p.relationships.dex.data.id.replace(/_/g, ' ')}`
                  : ''}
              </Text>
            </View>
          ))}
        </>
      )}

      {detail.description?.en ? (
        <>
          <Text style={styles.section}>About</Text>
          <Text style={styles.about}>
            {detail.description.en.replace(/<[^>]+>/g, '').slice(0, 600)}
          </Text>
        </>
      ) : null}

      <Attribution />
    </ScrollView>
  );
}

function Stat({label, value}: {label: string; value: string}) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#060a11',
    paddingHorizontal: 16,
  },
  center: {
    flex: 1,
    backgroundColor: '#060a11',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 14,
  },
  back: {
    paddingVertical: 6,
  },
  backText: {
    color: '#2f81f7',
    fontSize: 15,
    fontWeight: '600',
  },
  watchBtn: {
    borderWidth: 1,
    borderColor: '#2b3646',
    borderRadius: 18,
    paddingVertical: 6,
    paddingHorizontal: 14,
  },
  watchBtnActive: {
    borderColor: '#f5c542',
    backgroundColor: '#2a2410',
  },
  watchBtnText: {
    color: '#f2f3f5',
    fontSize: 13,
    fontWeight: '600',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    gap: 12,
  },
  logo: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#11161f',
  },
  name: {
    color: '#f2f3f5',
    fontSize: 21,
    fontWeight: '800',
  },
  symbol: {
    color: '#8a8f98',
    fontSize: 13,
    marginTop: 2,
  },
  price: {
    color: '#f2f3f5',
    fontSize: 30,
    fontWeight: '800',
    marginTop: 16,
  },
  priceUp: {
    color: '#14f195',
  },
  priceDown: {
    color: '#ea3943',
  },
  liveCaption: {
    color: '#8a8f98',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 3,
  },
  change: {
    fontSize: 13,
    marginTop: 4,
    marginBottom: 12,
  },
  rangeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  rangeBtn: {
    borderRadius: 14,
    paddingVertical: 5,
    paddingHorizontal: 12,
    backgroundColor: '#11161f',
  },
  rangeBtnActive: {
    backgroundColor: '#2f81f7',
  },
  rangeText: {
    color: '#8a8f98',
    fontSize: 12,
    fontWeight: '700',
  },
  rangeTextActive: {
    color: '#ffffff',
  },
  section: {
    color: '#f2f3f5',
    fontSize: 16,
    fontWeight: '700',
    marginTop: 22,
    marginBottom: 8,
  },
  stat: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#1b2431',
  },
  statLabel: {
    color: '#8a8f98',
    fontSize: 13,
  },
  statValue: {
    color: '#f2f3f5',
    fontSize: 13,
    fontWeight: '600',
  },
  pool: {
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#1b2431',
  },
  poolName: {
    color: '#f2f3f5',
    fontSize: 14,
    fontWeight: '600',
  },
  poolSub: {
    color: '#8a8f98',
    fontSize: 12,
    marginTop: 2,
  },
  about: {
    color: '#c6c9cf',
    fontSize: 13,
    lineHeight: 19,
  },
  error: {
    color: '#ea3943',
    marginTop: 16,
  },
});
