import React from 'react';
import {StyleSheet, Text, View} from 'react-native';

/**
 * CoinGecko attribution — required by the CoinGecko API terms and the
 * Long Tail hackathon brief. Shown at the bottom of data screens.
 */
export default function Attribution() {
  return (
    <View style={styles.wrap}>
      <Text style={styles.text}>Data provided by CoinGecko</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    paddingVertical: 14,
  },
  text: {
    color: '#6b7078',
    fontSize: 11,
  },
});
