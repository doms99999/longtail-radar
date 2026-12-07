# LongTail Radar

**A native Android app for Solana Seeker that surfaces long-tail Solana tokens with CoinGecko data.**

LongTail Radar is a submission for the **Superteam Earn "Long Tail: Seeker Mobile Apps with
Coingecko Data"** track (CoinGecko × Solana Mobile), part of the Long Tail hackathon.
The project was built during the hackathon window, starting **1 December 2026**, and
submitted ahead of the **15 December 2026, 23:59 UTC** deadline.

> Data provided by [CoinGecko](https://www.coingecko.com).

---

## What it does

Seeker owners hold Solana wallets, but discovering small, fast-moving "long-tail"
Solana tokens usually means juggling a desktop browser and a block explorer.
LongTail Radar puts that discovery flow in a native mobile app:

- **Radar (home)** — trending coins on CoinGecko, the top 24h movers in the Solana
  ecosystem, and the Solana ecosystem ranked by market cap, each with 7-day sparklines.
- **Search** — full-text search across CoinGecko's token index, so obscure long-tail
  tokens are two taps away.
- **Token detail** — live price, 24h/7d/30d changes, an interactive price-history
  chart (24H / 7D / 30D / 90D), market cap, volume, supply, ATH/ATL, the Solana mint
  address, and the token's **top Solana DEX pools with liquidity and 24h volume**
  from CoinGecko's onchain data.
- **Watchlist** — a personal watchlist stored on-device (AsyncStorage), with live
  prices refreshed from CoinGecko.
- **Wallet** — connect the Seeker wallet via the **Solana Mobile Wallet Adapter**,
  see the connected address and its live SOL balance, and sign a watchlist-backup
  message as proof of wallet ownership. The app is read-only: it never requests a
  transaction.

## How CoinGecko API drives the product

CoinGecko is the core data source — every number on screen comes from it
(`src/api/coingecko.ts`):

| Screen / feature | Endpoint |
| --- | --- |
| Solana ecosystem list + sparklines | `GET /api/v3/coins/markets?category=solana-ecosystem&sparkline=true` |
| Top movers | `GET /api/v3/coins/markets?category=solana-ecosystem&order=volume_desc` (sorted by 24h change) |
| Trending row | `GET /api/v3/search/trending` |
| Search | `GET /api/v3/search` |
| Token detail + stats | `GET /api/v3/coins/{id}` |
| Price chart | `GET /api/v3/coins/{id}/market_chart` |
| DEX pools on Solana | `GET /api/v3/onchain/networks/solana/tokens/{address}/pools` (GeckoTerminal) |
| Watchlist prices | `GET /api/v3/coins/markets?ids=…` |

Attribution: every data screen shows **"Data provided by CoinGecko"**, per the
CoinGecko attribution guidelines.

### API key

The app works keyless against CoinGecko's public API (rate-limited) for all
endpoints above **except the onchain pools endpoint, which requires an API
key**. To use a key, open the in-app **Settings** tab and paste your own
CoinGecko API key (for the hackathon, the complimentary **CoinGecko Analyst
plan** key). The key is stored only in the app's storage on your device,
and from the next request on the client switches to
`https://pro-api.coingecko.com/api/v3` and sends the `x-cg-pro-api-key`
header — the DEX pools section turns on, and clearing the key in Settings
reverts to keyless mode. A compile-time fallback key can also be set in
`src/config.ts` (`COINGECKO_API_KEY`) for private builds, but no real key
is ever committed to this repository.

## How Solana is used

- **Mobile Wallet Adapter** (`@solana-mobile/mobile-wallet-adapter-protocol-web3js`)
  for wallet authorization, deauthorization and message signing — the native
  standard for Solana Seeker / the Solana dApp Store. This is a genuine native
  React Native (bare) Android build, not a wrapped web app.
- **@solana/web3.js** against a public Solana RPC endpoint for read-only SOL
  balance lookups of the connected wallet.
- The signed watchlist-backup message demonstrates real wallet interaction
  (proof of ownership) without moving any funds.

## Tech stack

- React Native 0.76 (bare workflow, TypeScript, Hermes, New Architecture enabled)
- Solana Mobile Wallet Adapter + @solana/web3.js
- react-native-svg (sparklines + price chart), AsyncStorage (watchlist persistence)

## Setup

Prerequisites: Node ≥ 18, JDK 17, Android Studio / Android SDK (API 35).

```bash
git clone https://github.com/doms99999/longtail-radar.git
cd longtail-radar
npm install

# (optional) after installing, paste your CoinGecko API key in the app's Settings tab

# start Metro
npm start

# in another terminal — install on a device/emulator (Seeker or any Android)
npm run android
```

Type check:

```bash
npm run typecheck   # tsc --noEmit
```

## Building the APK

```bash
# from the repo root, after `npm install`
cd android
./gradlew assembleRelease
```

Output: `android/app/build/outputs/apk/release/app-release.apk`
(package `com.longtailradar`, minSdk 24, targetSdk 35). As in the standard
React Native template, the release build is signed with the debug keystore
(`android/app/debug.keystore`) so the APK can be built and installed for
review without private signing keys; use your own keystore for any
production release. The build is verified end to end: JS bundle (Metro),
codegen for all native modules, and CMake native builds for
arm64-v8a / armeabi-v7a / x86 / x86_64.

Notes for builders:

- `react-native-svg` is pinned to `15.9.0` — newer 15.x releases use codegen
  spec syntax that the React Native 0.76 codegen parser cannot process.
- `metro.config.js` enables `unstable_enablePackageExports`, required for
  `@solana-mobile/mobile-wallet-adapter-protocol` subpath exports
  (e.g. `/encoding`).

## Screenshots

Captured from the release APK running in an Android emulator with live
(keyless) CoinGecko data.

| Radar | Token detail | Wallet |
| --- | --- | --- |
| ![Radar](docs/screenshots/radar.png) | ![Token detail](docs/screenshots/token-detail.png) | ![Wallet](docs/screenshots/wallet.png) |
| Search | Watchlist | Wallet (no wallet installed) |
| ![Search](docs/screenshots/search.png) | ![Watchlist](docs/screenshots/watchlist.png) | ![Wallet without a wallet app](docs/screenshots/wallet-no-wallet.png) |

## Demo video

<!-- TODO: link the ≤3 minute demo video before submission -->

## License

MIT

---

*Built for the Long Tail hackathon (CoinGecko × Superteam × Solana Mobile), December 2026.
Data provided by CoinGecko.*
