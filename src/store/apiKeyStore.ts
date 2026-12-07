/**
 * Device-local CoinGecko API key store.
 *
 * The key the user pastes in Settings lives ONLY in AsyncStorage on their
 * device (and in this module's memory while the app runs). It is never
 * compiled into the JS bundle and never committed to the repository —
 * that is what makes it safe to ship this app from a public repo.
 *
 * `config.ts` reads the active key from here on every request, so saving
 * or clearing the key in Settings takes effect immediately, with no
 * reinstall and no app restart.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_KEY_STORAGE_KEY = 'longtail-radar:coingecko-api-key';

let deviceApiKey: string | null = null;

/** The key currently stored on this device, or null when none is set. */
export function getDeviceApiKey(): string | null {
  return deviceApiKey;
}

/** Load the persisted key into memory. Called once at app startup. */
export async function loadDeviceApiKey(): Promise<void> {
  try {
    const stored = await AsyncStorage.getItem(API_KEY_STORAGE_KEY);
    deviceApiKey = stored && stored.trim().length > 0 ? stored.trim() : null;
  } catch {
    // Storage unavailable — app continues keyless for this session.
    deviceApiKey = null;
  }
}

/**
 * Save (or, with null/empty, clear) the device key. The in-memory value is
 * updated first so the very next API request already uses the new state.
 */
export async function setDeviceApiKey(key: string | null): Promise<void> {
  const trimmed = (key ?? '').trim();
  deviceApiKey = trimmed.length > 0 ? trimmed : null;
  try {
    if (deviceApiKey) {
      await AsyncStorage.setItem(API_KEY_STORAGE_KEY, deviceApiKey);
    } else {
      await AsyncStorage.removeItem(API_KEY_STORAGE_KEY);
    }
  } catch {
    // Persistence failed — the in-memory value still applies this session.
  }
}
