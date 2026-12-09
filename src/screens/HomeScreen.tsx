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
import {
  fetchCategoryMarkets,
  fetchSolanaMarkets,
  fetchTopMovers,
  fetchTrending,
} from '../api/coingecko';
import Attribution from '../components/Attribution';
import TokenRow from '../components/TokenRow';
import {MarketToken, TrendingToken} from '../types';

interface Props {
  onSelectToken: (id: string) => void;
}

/**
 * Browsable categories. Every CoinGecko category id below was verified
 * live on 2026-12-09 (`GET /coins/markets?category=<id>` returned data
 * for each) — no guessed slugs. Tokenized stocks/commodities/ETFs with
 * a Solana mint open the same detail screen with the Jupiter trade
 * panel enabled; the rest degrade gracefully there.
 */
const CATEGORIES: Array<{key: string; label: string; categoryId: string | null}> = [
  {key: 'all', label: 'All · Trending', categoryId: null},
  {key: 'crypto', label: 'Crypto', categoryId: 'solana-ecosystem'},
  {key: 'stocks', label: 'Stocks', categoryId: 'tokenized-stock'},
  {key: 'xstocks', label: 'xStocks', categoryId: 'xstocks-ecosystem'},
  {key: 'etf', label: 'ETF', categoryId: 'tokenized-exchange-traded-funds-etfs'},
  {key: 'commodities', label: 'Commodities', categoryId: 'tokenized-commodities'},
  {key: 'rwa', label: 'RWA', categoryId: 'real-world-assets-rwa'},
  {key: 'memes', label: 'Memes', categoryId: 'solana-meme-coins'},
  {key: 'ai', label: 'AI', categoryId: 'artificial-intelligence'},
  {key: 'depin', label: 'DePIN', categoryId: 'depin'},
];

export default function HomeScreen({onSelectToken}: Props) {
  const [trending, setTrending] = useState<TrendingToken[]>([]);
  const [movers, setMovers] = useState<MarketToken[]>([]);
  const [markets, setMarkets] = useState<MarketToken[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [categoryTokens, setCategoryTokens] = useState<
    Record<string, MarketToken[]>
  >({});
  const [categoryLoading, setCategoryLoading] = useState(false);
  const [categoryError, setCategoryError] = useState<string | null>(null);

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

  const loadCategory = useCallback(
    async (cat: (typeof CATEGORIES)[number], force = false) => {
      if (!cat.categoryId) {
        return;
      }
      if (!force && categoryTokens[cat.key]) {
        return;
      }
      setCategoryLoading(true);
      setCategoryError(null);
      try {
        const tokens = await fetchCategoryMarkets(cat.categoryId);
        setCategoryTokens(prev => ({...prev, [cat.key]: tokens}));
      } catch {
        setCategoryError(
          `Could not load the ${cat.label} category. Check your connection and tap the category again to retry.`,
        );
      } finally {
        setCategoryLoading(false);
        setRefreshing(false);
      }
    },
    [categoryTokens],
  );

  useEffect(() => {
    if (category.categoryId) {
      loadCategory(category);
    }
  }, [category, loadCategory]);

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
            if (category.categoryId) {
              loadCategory(category, true);
            } else {
              load();
            }
          }}
        />
      }>
      <Text style={styles.title}>LongTail Radar</Text>
      <Text style={styles.subtitle}>
        Crypto, tokenized stocks, ETFs, commodities and RWA on Solana —
        surfaced and tradable with CoinGecko data.
      </Text>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.catRow}>
        {CATEGORIES.map(c => (
          <TouchableOpacity
            key={c.key}
            style={[
              styles.catChip,
              category.key === c.key && styles.catChipActive,
            ]}
            onPress={() => setCategory(c)}>
            <Text
              style={[
                styles.catChipText,
                category.key === c.key && styles.catChipTextActive,
              ]}>
              {c.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {category.categoryId ? (
        <>
          <Text style={styles.section}>{category.label} · by market cap</Text>
          {categoryLoading && (
            <ActivityIndicator color="#9945ff" style={styles.catSpinner} />
          )}
          {categoryError && <Text style={styles.error}>{categoryError}</Text>}
          {(categoryTokens[category.key] ?? []).map(t => (
            <TokenRow key={t.id} token={t} onPress={onSelectToken} />
          ))}
          {!categoryLoading &&
            !categoryError &&
            (categoryTokens[category.key] ?? []).length === 0 && (
              <Text style={styles.mutedPadded}>No tokens returned.</Text>
            )}
        </>
      ) : (
        <>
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
        </>
      )}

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
  catRow: {
    marginTop: 14,
    maxHeight: 44,
  },
  catChip: {
    borderRadius: 18,
    paddingVertical: 7,
    paddingHorizontal: 14,
    marginLeft: 12,
    backgroundColor: '#1b1e24',
    borderWidth: 1,
    borderColor: '#3a3f47',
  },
  catChipActive: {
    backgroundColor: '#9945ff',
    borderColor: '#9945ff',
  },
  catChipText: {
    color: '#8a8f98',
    fontSize: 13,
    fontWeight: '700',
  },
  catChipTextActive: {
    color: '#ffffff',
  },
  catSpinner: {
    marginVertical: 18,
  },
  mutedPadded: {
    color: '#8a8f98',
    paddingHorizontal: 16,
    marginTop: 8,
  },
});
