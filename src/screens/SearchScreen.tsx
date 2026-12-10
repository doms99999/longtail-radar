import React, {useEffect, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {searchTokens} from '../api/coingecko';
import Attribution from '../components/Attribution';
import {SearchResultToken} from '../types';

interface Props {
  onSelectToken: (id: string) => void;
}

export default function SearchScreen({onSelectToken}: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultToken[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (debounce.current) {
      clearTimeout(debounce.current);
    }
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    debounce.current = setTimeout(async () => {
      try {
        setError(null);
        setResults(await searchTokens(q));
      } catch {
        setError('Search failed. CoinGecko may be rate-limiting — try again.');
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 450);
    return () => {
      if (debounce.current) {
        clearTimeout(debounce.current);
      }
    };
  }, [query]);

  return (
    <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Search tokens</Text>
      <TextInput
        style={styles.input}
        placeholder="Search by name or symbol — try a long-tail Solana token"
        placeholderTextColor="#6b7078"
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        autoCorrect={false}
      />
      {loading && <ActivityIndicator color="#2f81f7" style={styles.spinner} />}
      {error && <Text style={styles.error}>{error}</Text>}
      {!loading && query.trim().length >= 2 && results.length === 0 && !error && (
        <Text style={styles.muted}>No tokens found for “{query.trim()}”.</Text>
      )}
      {results.map(t => (
        <TouchableOpacity
          key={t.id}
          style={styles.row}
          onPress={() => onSelectToken(t.id)}>
          <Image source={{uri: t.thumb}} style={styles.icon} />
          <View style={styles.col}>
            <Text style={styles.name}>{t.name}</Text>
            <Text style={styles.sub}>
              {t.symbol.toUpperCase()}
              {t.market_cap_rank ? ` · Rank #${t.market_cap_rank}` : ''}
            </Text>
          </View>
        </TouchableOpacity>
      ))}
      <Attribution />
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
    marginBottom: 12,
  },
  input: {
    backgroundColor: '#11161f',
    borderRadius: 12,
    color: '#f2f3f5',
    fontSize: 15,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  spinner: {
    marginTop: 18,
  },
  error: {
    color: '#ea3943',
    marginTop: 14,
  },
  muted: {
    color: '#8a8f98',
    marginTop: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#1b2431',
  },
  icon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    marginRight: 12,
    backgroundColor: '#11161f',
  },
  col: {
    flex: 1,
  },
  name: {
    color: '#f2f3f5',
    fontSize: 15,
    fontWeight: '600',
  },
  sub: {
    color: '#8a8f98',
    fontSize: 12,
    marginTop: 2,
  },
});
