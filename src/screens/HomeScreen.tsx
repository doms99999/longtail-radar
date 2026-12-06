import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {fetchSolanaMarkets, fetchTopMovers, fetchTrending} from '../api/coingecko';
import Attribution from '../components/Attribution';
import TokenRow from '../components/TokenRow';
import {MarketToken, TrendingToken} from '../types';

interface Props {
  onSelectToken: (id: string) => void;
}

export default function HomeScreen({onSelectToken}: Props) {
  const [trending, setTrending] = useState<TrendingToken[]>([]);
  const [movers, setMovers] = useState<MarketToken[]>([]);
  const [markets, setMarkets] = useState<MarketToken[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [t, m, all] = await Promise.all([
        fetchTrending(),
        fetchTopMovers(10),
        fetchSolanaMarkets(50),
      ]);
      setTrending(t);
      setMovers(m);
      setMarkets(all);
    } catch (e) {
      setError(
        'Could not load CoinGecko data. Check your connection and pull to retry.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#9945ff" />
        <Text style={styles.muted}>Loading CoinGecko data…</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            load();
          }}
        />
      }>
      <Text style={styles.title}>LongTail Radar</Text>
      <Text style={styles.subtitle}>
        Long-tail Solana tokens, surfaced with CoinGecko data.
      </Text>

      {error && <Text style={styles.error}>{error}</Text>}

      <Text style={styles.section}>🔥 Trending on CoinGecko</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {trending.map(t => (
          <TouchableOpacity
            key={t.id}
            style={styles.chip}
            onPress={() => onSelectToken(t.id)}>
            <Image source={{uri: t.thumb}} style={styles.chipIcon} />
            <Text style={styles.chipText}>
              {t.symbol.toUpperCase()}
              {t.market_cap_rank ? `  #${t.market_cap_rank}` : ''}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <Text style={styles.section}>🚀 Top movers · Solana ecosystem · 24h</Text>
      {movers.map(t => (
        <TokenRow key={t.id} token={t} onPress={onSelectToken} />
      ))}

      <Text style={styles.section}>◎ Solana ecosystem by market cap</Text>
      {markets.map(t => (
        <TokenRow key={t.id} token={t} onPress={onSelectToken} />
      ))}

      <Attribution />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0d0f12',
  },
  center: {
    flex: 1,
    backgroundColor: '#0d0f12',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  muted: {
    color: '#8a8f98',
  },
  title: {
    color: '#f2f3f5',
    fontSize: 26,
    fontWeight: '800',
    paddingHorizontal: 16,
    paddingTop: 18,
  },
  subtitle: {
    color: '#8a8f98',
    fontSize: 13,
    paddingHorizontal: 16,
    marginTop: 4,
  },
  error: {
    color: '#ea3943',
    paddingHorizontal: 16,
    marginTop: 12,
  },
  section: {
    color: '#f2f3f5',
    fontSize: 16,
    fontWeight: '700',
    paddingHorizontal: 16,
    marginTop: 22,
    marginBottom: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1b1e24',
    borderRadius: 20,
    paddingVertical: 7,
    paddingHorizontal: 12,
    marginLeft: 12,
  },
  chipIcon: {
    width: 18,
    height: 18,
    borderRadius: 9,
    marginRight: 7,
  },
  chipText: {
    color: '#f2f3f5',
    fontSize: 13,
    fontWeight: '600',
  },
});
