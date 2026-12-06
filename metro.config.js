const {getDefaultConfig, mergeConfig} = require('@react-native/metro-config');

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('metro-config').MetroConfig}
 */
const config = {
  resolver: {
    // Required by @solana-mobile/mobile-wallet-adapter-protocol (and other
    // modern Solana packages): it exposes subpaths such as ./encoding only
    // through the package.json "exports" map, which Metro resolves only when
    // package exports are enabled.
    unstable_enablePackageExports: true,
  },
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
