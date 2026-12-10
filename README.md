# LongTail Radar

**A pocket trading terminal for the long tail: tokenized stocks, ETFs,
commodities, RWAs and small Solana tokens in one native Android app for
Solana Seeker — priced live by CoinGecko, tradable in two taps through
Jupiter.**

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
- **Full market categories** — a category bar on the Radar browses complete
  markets, not just crypto: **Crypto** (Solana ecosystem), **tokenized Stocks**,
  **xStocks**, tokenized **ETFs**, tokenized **Commodities** (gold, silver, …),
  **RWA**, **Memes**, **AI** and **DePIN** — every one a live CoinGecko category
  (`/coins/markets?category=…`), each row with price, 24h change and sparkline.
- **Search** — full-text search across CoinGecko's token index, so obscure long-tail
  tokens (and tokenized stocks) are two taps away.
- **Token detail** — live price, 24h/7d/30d changes, an interactive price-history
  chart (24H / 7D / 30D / 90D), market cap, volume, supply, ATH/ATL, the Solana mint
  address, and the token's **top Solana DEX pools with liquidity and 24h volume**
  from CoinGecko's onchain data.
- **Trade (Jupiter swap)** — every token with a Solana mint gets a full trade
  panel on its detail page: swap the token ⇄ SOL or ⇄ USDC with live Jupiter
  quotes. This is exactly the hackathon's **"Tokenized stocks in your pocket"**
  idea — find and *trade* tokenized stocks (NVDAX, TSLAX, SP500 xStock, …) next
  to regular Solana tokens, with **each token's price against its reference
  asset and its liquidity shown before you trade**: the panel displays the
  CoinGecko reference price vs the Jupiter quote-implied price (spread %), the
  top CoinGecko pool liquidity, the rate, price impact (tiered warnings, extra
  confirmation above 5%), minimum received, estimated AMM fees, the route, and
  a mint/freeze-authority warning read from the mint account on-chain. It also
  covers the official **one-tap swap** and **buy through wallet** ideas:
  balance display with 25% / 50% / MAX (auto-reserving 0.01 SOL for fees),
  quick-buy 0.1 / 0.5 / 1 SOL chips, slippage presets + custom, quotes that
  auto-refresh every 20 s and are **re-quoted immediately before signing**.
  The swap transaction is built by Jupiter and signed and sent in the
  user's own wallet via Mobile Wallet Adapter (`signAndSendTransactions`),
  then confirmed on-chain with the signature linked to Solscan; an
  empty/null transaction from the API is rejected before any wallet prompt.
  Tokens without a Solana mint show a clear "cannot be traded on
  Solana" note instead of a broken panel.
- **Watchlist** — a personal watchlist stored on-device (AsyncStorage), with live
  prices refreshed from CoinGecko.
- **Wallet** — connect the Seeker wallet via the **Solana Mobile Wallet Adapter**,
  see the connected address and its live SOL balance, and sign a watchlist-backup
  message as proof of wallet ownership. Browsing is read-only; the only
  transactions the app ever builds are Jupiter swaps on the Trade panel, and
  those are always reviewed, approved and signed by the user in their wallet.

## How CoinGecko API drives the product

CoinGecko is the core data source — every number on screen comes from it
(`src/api/coingecko.ts`):

| Screen / feature | Endpoint |
| --- | --- |
| Solana ecosystem list + sparklines | `GET /api/v3/coins/markets?category=solana-ecosystem&sparkline=true` |
| Category browser (Stocks / xStocks / ETF / Commodities / RWA / Memes / AI / DePIN) | `GET /api/v3/coins/markets?category=<id>` — ids `tokenized-stock`, `xstocks-ecosystem`, `tokenized-exchange-traded-funds-etfs`, `tokenized-commodities`, `real-world-assets-rwa`, `solana-meme-coins`, `artificial-intelligence`, `depin`, each verified live against the API |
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
  for wallet authorization, deauthorization, message signing and
  `signAndSendTransactions` — the native standard for Solana Seeker / the
  Solana dApp Store. This is a genuine native React Native (bare) Android
  build, not a wrapped web app.
- **Jupiter Aggregator** (`https://api.jup.ag/swap/v1` quote + swap build,
  verified live; the legacy v6 host no longer answers) for swap routing —
  the same aggregator behind Jupiter Mobile. An empty/null transaction from
  the API is rejected before any wallet prompt, and every swap uses a fresh
  interactive authorization in its signing session.
- **@solana/web3.js** against a public Solana RPC endpoint for SOL/token
  balance lookups, mint decimals and mint/freeze authority reads (parsed mint
  account — never hardcoded), and transaction confirmation.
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
(keyless) CoinGecko data and live Jupiter quotes. Current blue-black theme;
the tokenized-stock captures are from the Trade-panel QA session.

| Radar — full market categories | Stocks category | NVIDIA xStock detail |
| --- | --- | --- |
| ![Radar](docs/screenshots/radar.png) | ![Stocks category](docs/screenshots/categories.png) | ![Token detail](docs/screenshots/token-detail.png) |
| Trade panel — live Jupiter quote (NVDAX) | Search | Wallet (Mobile Wallet Adapter) |
| ![Trade panel](docs/screenshots/trade-panel.png) | ![Search](docs/screenshots/search.png) | ![Wallet](docs/screenshots/wallet.png) |
| Watchlist | Settings — your CoinGecko key, on-device only | |
| ![Watchlist](docs/screenshots/watchlist.png) | ![Settings](docs/screenshots/settings.png) | |

## Demo video

https://youtube.com/shorts/ZzYyqrDs3vc (recorded before the Trade panel and
category browser landed; the current APK adds both)

## License

MIT

---

*Built for the Long Tail hackathon (CoinGecko × Superteam × Solana Mobile), December 2026.
Data provided by CoinGecko.*
