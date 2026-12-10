import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
} from 'react-native';
import {fetchMarketsByIds} from '../api/coingecko';
import Attribution from '../components/Attribution';
import TokenRow from '../components/TokenRow';
import {useAppState} from '../store/AppContext';
import {MarketToken} from '../types';

interface Props {
  onSelectToken: (id: string) => void;
}

export default function WatchlistScreen({onSelectToken}: Props) {
  const {watchlist} = useAppState();
  const [tokens, setTokens] = useState<MarketToken[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (watchlist.length === 0) {
      setTokens([]);
      return;
    }
    setLoading(true);
    try {
      const data = await fetchMarketsByIds(watchlist);
      // Keep the user's watchlist order, not market-cap order.
      const byId = new Map(data.map(t => [t.id, t]));
      setTokens(
        watchlist
          .map(id => byId.get(id))
          .filter((t): t is MarketToken => t != null),
      );
    } catch {
      // Keep previous data on transient failures.
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [watchlist]);

  useEffect(() => {
    load();
  }, [load]);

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
      <Text style={styles.title}>Watchlist</Text>
      <Text style={styles.subtitle}>
        Stored locally on this device. Open a token and tap ☆ Watch to add it.
      </Text>
      {loading && tokens.length === 0 && (
        <ActivityIndicator color="#2f81f7" style={styles.spinner} />
      )}
      {watchlist.length === 0 && (
        <Text style={styles.empty}>
          Nothing here yet — your long-tail radar is empty. Add a token from
          its detail page.
        </Text>
      )}
      {tokens.map(t => (
        <TokenRow key={t.id} token={t} onPress={onSelectToken} />
      ))}
      <Attribution />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#060a11',
  },
  title: {
    color: '#f2f3f5',
    fontSize: 22,
    fontWeight: '800',
    paddingHorizontal: 16,
    paddingTop: 18,
  },
  subtitle: {
    color: '#8a8f98',
    fontSize: 13,
    paddingHorizontal: 16,
    marginTop: 4,
    marginBottom: 8,
  },
  spinner: {
    marginTop: 20,
  },
  empty: {
    color: '#8a8f98',
    paddingHorizontal: 16,
    marginTop: 18,
    lineHeight: 20,
  },
});
