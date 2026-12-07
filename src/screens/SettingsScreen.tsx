import React, {useEffect, useState} from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {hasProKey} from '../config';
import {
  getDeviceApiKey,
  loadDeviceApiKey,
  setDeviceApiKey,
} from '../store/apiKeyStore';

/** Mask a key for display: only the last 4 characters stay visible. */
function maskKey(key: string): string {
  return key.length <= 4 ? '••••' : `••••••••${key.slice(-4)}`;
}

export default function SettingsScreen() {
  const [draft, setDraft] = useState('');
  const [savedKey, setSavedKey] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  // Reflect the key already stored on this device when the screen opens.
  useEffect(() => {
    (async () => {
      await loadDeviceApiKey();
      const existing = getDeviceApiKey();
      setSavedKey(existing);
      setDraft(existing ?? '');
    })();
  }, []);

  const onSave = async () => {
    const key = draft.trim();
    if (key.length === 0) {
      setStatus('Paste a key first, or use Clear to remove the saved key.');
      return;
    }
    await setDeviceApiKey(key);
    setSavedKey(key);
    setDraft(key);
    setStatus(
      'Key saved on this device. Pro API is now active — including the DEX pools section on token pages.',
    );
  };

  const onClear = async () => {
    await setDeviceApiKey(null);
    setSavedKey(null);
    setDraft('');
    setStatus(
      'Key removed. The app is back to the public keyless API (lower rate limits, DEX pools hidden).',
    );
  };

  const proActive = hasProKey();

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.title}>Settings</Text>

      <Text style={styles.section}>CoinGecko API key (optional)</Text>
      <Text style={styles.body}>
        LongTail Radar works without a key on CoinGecko's public API. Paste
        your own CoinGecko API key (for example the complimentary Analyst
        plan key from the hackathon form) to switch to the Pro API: much
        higher rate limits, and the DEX pools section on token pages —
        which needs a key — turns on.
      </Text>
      <Text style={styles.body}>
        The key is stored only in this app's storage on this device. It is
        never sent anywhere except to CoinGecko as the request header, and
        it is never part of the app download.
      </Text>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>Current mode</Text>
        <Text style={[styles.mode, proActive && styles.modePro]}>
          {proActive ? 'Pro API active' : 'Public API (keyless)'}
        </Text>
        {savedKey && (
          <Text style={styles.cardLabel}>Saved key: {maskKey(savedKey)}</Text>
        )}
      </View>

      <TextInput
        style={styles.input}
        value={draft}
        onChangeText={setDraft}
        placeholder="Paste your CoinGecko API key"
        placeholderTextColor="#5c6169"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        textContentType="none"
      />

      <TouchableOpacity style={styles.primaryBtn} onPress={onSave}>
        <Text style={styles.primaryBtnText}>Save key</Text>
      </TouchableOpacity>

      {savedKey && (
        <TouchableOpacity style={styles.secondaryBtn} onPress={onClear}>
          <Text style={styles.secondaryBtnText}>Clear saved key</Text>
        </TouchableOpacity>
      )}

      {status && <Text style={styles.status}>{status}</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0d0f12',
    paddingHorizontal: 16,
  },
  title: {
    color: '#f2f3f5',
    fontSize: 22,
    fontWeight: '800',
    paddingTop: 18,
  },
  section: {
    color: '#f2f3f5',
    fontSize: 16,
    fontWeight: '700',
    marginTop: 22,
  },
  body: {
    color: '#8a8f98',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
  },
  card: {
    backgroundColor: '#1b1e24',
    borderRadius: 12,
    padding: 14,
    marginTop: 16,
  },
  cardLabel: {
    color: '#8a8f98',
    fontSize: 12,
    marginTop: 4,
  },
  mode: {
    color: '#f2f3f5',
    fontSize: 16,
    fontWeight: '700',
    marginTop: 4,
  },
  modePro: {
    color: '#14f195',
  },
  input: {
    backgroundColor: '#1b1e24',
    borderColor: '#2c3038',
    borderWidth: 1,
    borderRadius: 12,
    color: '#f2f3f5',
    fontSize: 14,
    marginTop: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  primaryBtn: {
    backgroundColor: '#9945ff',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 16,
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: '#3a3f47',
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
  status: {
    color: '#c6c9cf',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 16,
    marginBottom: 24,
  },
});
