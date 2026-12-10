import React, {useEffect, useState} from 'react';
import {
  BackHandler,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import HomeScreen from './src/screens/HomeScreen';
import SearchScreen from './src/screens/SearchScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import TokenDetailScreen from './src/screens/TokenDetailScreen';
import WalletScreen from './src/screens/WalletScreen';
import WatchlistScreen from './src/screens/WatchlistScreen';
import {AppProvider} from './src/store/AppContext';

type Tab = 'home' | 'search' | 'watchlist' | 'wallet' | 'settings';

const TABS: {key: Tab; label: string}[] = [
  {key: 'home', label: 'Radar'},
  {key: 'search', label: 'Search'},
  {key: 'watchlist', label: 'Watchlist'},
  {key: 'wallet', label: 'Wallet'},
  {key: 'settings', label: 'Settings'},
];

function Root() {
  const [tab, setTab] = useState<Tab>('home');
  const [selectedToken, setSelectedToken] = useState<string | null>(null);

  // Hardware back on the detail screen returns to the list instead of
  // exiting the app (detail is a state-level screen in a single activity).
  useEffect(() => {
    if (!selectedToken) {
      return;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setSelectedToken(null);
      return true;
    });
    return () => sub.remove();
  }, [selectedToken]);

  // The detail screen renders as a full-screen OVERLAY on top of the
  // tab tree instead of replacing it. Replacing it unmounted the list
  // screens, so coming back from any token reset the Home category
  // filter to "All · Trending", refetched every list and lost the
  // scroll position — the user had to re-navigate after every token.
  // Keeping the lists mounted preserves category, data and scroll.
  return (
    <View style={styles.root}>
      <View style={styles.body}>
        {tab === 'home' && <HomeScreen onSelectToken={setSelectedToken} />}
        {tab === 'search' && <SearchScreen onSelectToken={setSelectedToken} />}
        {tab === 'watchlist' && (
          <WatchlistScreen onSelectToken={setSelectedToken} />
        )}
        {tab === 'wallet' && <WalletScreen />}
        {tab === 'settings' && <SettingsScreen />}
      </View>
      {selectedToken && (
        <View style={styles.detailOverlay}>
          <TokenDetailScreen
            tokenId={selectedToken}
            onBack={() => setSelectedToken(null)}
          />
        </View>
      )}
      <View style={styles.tabBar}>
        {TABS.map(t => (
          <TouchableOpacity
            key={t.key}
            style={styles.tab}
            onPress={() => setTab(t.key)}>
            <Text
              style={[styles.tabText, tab === t.key && styles.tabTextActive]}>
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

export default function App() {
  return (
    <AppProvider>
      <SafeAreaView style={styles.root}>
        <StatusBar barStyle="light-content" backgroundColor="#060a11" />
        <Root />
      </SafeAreaView>
    </AppProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#060a11',
  },
  body: {
    flex: 1,
  },
  detailOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#060a11',
    elevation: 10,
    zIndex: 10,
  },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#1b2431',
    backgroundColor: '#0a0f16',
    paddingBottom: 6,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
  },
  tabText: {
    color: '#8a8f98',
    fontSize: 13,
    fontWeight: '600',
  },
  tabTextActive: {
    color: '#2f81f7',
  },
});
