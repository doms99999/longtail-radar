import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {ConnectedWallet} from '../api/solana';
import {loadDeviceApiKey} from './apiKeyStore';

const WATCHLIST_KEY = 'longtail-radar:watchlist';
const WALLET_KEY = 'longtail-radar:wallet';

interface AppState {
  watchlist: string[];
  toggleWatchlist: (id: string) => void;
  isWatched: (id: string) => boolean;
  wallet: ConnectedWallet | null;
  setWallet: (w: ConnectedWallet | null) => void;
}

const AppContext = createContext<AppState>({
  watchlist: [],
  toggleWatchlist: () => undefined,
  isWatched: () => false,
  wallet: null,
  setWallet: () => undefined,
});

export function AppProvider({children}: {children: ReactNode}) {
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [wallet, setWalletState] = useState<ConnectedWallet | null>(null);
  // Children render only after persisted state (watchlist, wallet and the
  // device-local CoinGecko API key) has loaded: child effects run before
  // parent effects, so without this gate the first API requests of a cold
  // start would race the key load and go out keyless.
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      // Load the device-local CoinGecko API key first so the earliest API
      // requests already use it when one is saved.
      await loadDeviceApiKey();
      try {
        const [storedList, storedWallet] = await Promise.all([
          AsyncStorage.getItem(WATCHLIST_KEY),
          AsyncStorage.getItem(WALLET_KEY),
        ]);
        if (storedList) {
          setWatchlist(JSON.parse(storedList) as string[]);
        }
        if (storedWallet) {
          setWalletState(JSON.parse(storedWallet) as ConnectedWallet);
        }
      } catch {
        // Storage unavailable — app continues with in-memory state.
      } finally {
        setReady(true);
      }
    })();
  }, []);

  const toggleWatchlist = useCallback((id: string) => {
    setWatchlist(prev => {
      const next = prev.includes(id)
        ? prev.filter(x => x !== id)
        : [...prev, id];
      AsyncStorage.setItem(WATCHLIST_KEY, JSON.stringify(next)).catch(
        () => undefined,
      );
      return next;
    });
  }, []);

  const isWatched = useCallback(
    (id: string) => watchlist.includes(id),
    [watchlist],
  );

  const setWallet = useCallback((w: ConnectedWallet | null) => {
    setWalletState(w);
    if (w) {
      AsyncStorage.setItem(WALLET_KEY, JSON.stringify(w)).catch(
        () => undefined,
      );
    } else {
      AsyncStorage.removeItem(WALLET_KEY).catch(() => undefined);
    }
  }, []);

  const value = useMemo(
    () => ({watchlist, toggleWatchlist, isWatched, wallet, setWallet}),
    [watchlist, toggleWatchlist, isWatched, wallet, setWallet],
  );

  return (
    <AppContext.Provider value={value}>
      {ready ? children : null}
    </AppContext.Provider>
  );
}

export function useAppState(): AppState {
  return useContext(AppContext);
}
