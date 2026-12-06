/** Small formatting helpers shared across screens. */

export function formatUsd(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) {
    return '—';
  }
  if (value >= 1) {
    return `$${value.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  if (value >= 0.01) {
    return `$${value.toFixed(4)}`;
  }
  // Long-tail tokens often trade far below a cent — keep precision.
  return `$${value.toFixed(8)}`;
}

export function formatCompactUsd(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) {
    return '—';
  }
  return `$${Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 2,
  }).format(value)}`;
}

export function formatPct(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) {
    return '—';
  }
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}%`;
}

export function pctColor(value: number | null | undefined): string {
  if (value == null) {
    return '#8a8f98';
  }
  return value >= 0 ? '#16c784' : '#ea3943';
}

export function shortAddress(address: string): string {
  if (address.length <= 12) {
    return address;
  }
  return `${address.slice(0, 6)}…${address.slice(-6)}`;
}
