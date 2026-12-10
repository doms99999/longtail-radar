import React from 'react';
import {Image, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {MarketToken} from '../types';
import {formatCompactUsd, formatPct, formatUsd, pctColor} from '../utils/format';
import Sparkline from './Sparkline';

interface Props {
  token: MarketToken;
  onPress: (id: string) => void;
}

export default function TokenRow({token, onPress}: Props) {
  const change = token.price_change_percentage_24h;
  return (
    <TouchableOpacity style={styles.row} onPress={() => onPress(token.id)}>
      <Image source={{uri: token.image}} style={styles.icon} />
      <View style={styles.nameCol}>
        <Text style={styles.name} numberOfLines={1}>
          {token.name}
        </Text>
        <Text style={styles.sub}>
          {token.symbol.toUpperCase()}
          {token.market_cap_rank ? ` · #${token.market_cap_rank}` : ''} · MC{' '}
          {formatCompactUsd(token.market_cap)}
        </Text>
      </View>
      {token.sparkline_in_7d ? (
        <Sparkline
          data={token.sparkline_in_7d.price}
          positive={(token.price_change_percentage_7d_in_currency ?? 0) >= 0}
        />
      ) : (
        <View style={styles.sparkPlaceholder} />
      )}
      <View style={styles.priceCol}>
        <Text style={styles.price}>{formatUsd(token.current_price)}</Text>
        <Text style={[styles.change, {color: pctColor(change)}]}>
          {formatPct(change)} 24h
        </Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#1b2431',
  },
  icon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    marginRight: 12,
    backgroundColor: '#11161f',
  },
  nameCol: {
    flex: 1,
    marginRight: 8,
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
  sparkPlaceholder: {
    width: 72,
  },
  priceCol: {
    alignItems: 'flex-end',
    marginLeft: 10,
    minWidth: 86,
  },
  price: {
    color: '#f2f3f5',
    fontSize: 14,
    fontWeight: '600',
  },
  change: {
    fontSize: 12,
    marginTop: 2,
  },
});
