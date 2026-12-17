# TapMaybe v2 — Shared Contracts & REST API Addendum

> **Parent Contract:** [`docs/contracts/API_CONTRACT.md`](./API_CONTRACT.md) (100% backward compatible — all v1 routes, types, and envelopes remain valid)  
> **Shared Package:** `@tapmaybe/shared` (`packages/shared/src/{types,constants,format,validators,index}.ts`)  
> **Scope:** Real Two-Sided Customer ↔ Merchant On-Chain Commerce, Custom Merchant Catalog & On-Chain Economics, Live Mobile QR Pay (`/pay/[orderId]`), and Real Solana Devnet L1 Withdrawals  
> **Owners:** `architect` (`packages/shared/`, `docs/contracts/`) · `be-eng` (`apps/web/src/app/api/**`, `apps/web/src/server/**`) · `fe-eng` (`apps/web/src/{app,components,hooks,lib}/**`)  
> **Status:** Frozen v2 Contract

---

## 1. Conventions & Envelope Rules

- All v2 endpoints follow the exact v1 HTTP envelope conventions from `API_CONTRACT.md §2`:
  - **Success (`200 OK` / `201 Created`):** `{ "ok": true, "data": <ResponseDTO> }`
  - **Error (`4xx` / `5xx`):** `ApiErrorBody` (`{ "ok": false, "error": { "code", "message", "retryable", "details?" } }`)
  - **Runtime:** Next.js App Router Node.js runtime (`export const runtime = "nodejs"; export const dynamic = "force-dynamic";`), `Cache-Control: no-store, max-age=0`.
- **Units:** All USD/USDC amounts are integer micro-units (`1_000_000 = $1.00`, 6 decimals). Stock token quantities (`NVDAx`, `NETx`) are 6-decimal integer raw units.
- **Address Validation:** All wallet destinations use `solanaAddressSchema` (`base58PubkeySchema`), verifying canonical 32-byte base58 Solana public keys via `@solana/web3.js`.
- **Menu Price Compatibility:** `MenuItemDTO` carries both `priceUsdcMicro` (v1) and `priceMicroUsdc` (v2) set to the exact same integer value, plus `priceFormatted` and `icon`. Use `normalizeMenuItem()` from `@tapmaybe/shared` when persisting or returning custom items.

---

## 2. Shared v2 Constants, Helpers & Error Codes (`@tapmaybe/shared`)

### 2.1 Constants (`constants.ts`)
- `ECONOMICS_PRESETS`:
  - `"demo"` (`Hackathon Demo`): `promoBps: 400`, `freeThreshold: 35`, `stockThreshold: 70` → **35% Free / 35% Stock / 30% Normal**
  - `"cafe"` (`Real Cafe Economics`): `promoBps: 400`, `freeThreshold: 2`, `stockThreshold: 10` → **2% Free / 8% Stock / 90% Normal**
- `MIN_CUSTOM_ORDER_MICRO_USDC = 500_000` (`$0.50`)
- `MAX_CUSTOM_ORDER_MICRO_USDC = 250_000_000` (`$250.00`)
- `MAX_PROMO_BPS = 1500` (`15.00%`)
- `MIN_POOL_FUND_MICRO_USDC = 500_000` (`$0.50`)
- `MAX_POOL_FUND_MICRO_USDC = 10_000_000_000` (`$10,000.00`)
- `DEFAULT_SHOP_NAME = "TapMaybe Cafe"`
- `DEFAULT_SHOP_TAGLINE = "Specialty coffee · Instant on-chain rewards"`
- `DEFAULT_ORDER_EXPIRY_MS = 900_000` (`15 minutes`)
- `MENU_ITEM_ICONS = ["latte", "matcha", "croissant", "espresso", "boba", "custom"]`

### 2.2 Pure Helpers (`format.ts`)
- `computeEstimatedFreeCoffeesCovered(balanceUsdcMicro, averageItemPriceMicroUsdc = 5_000_000): number`
- `deriveOddsFromThresholds(freeThreshold, stockThreshold): { freeOddsPct, stockOddsPct, normalOddsPct }`
- `detectEconomicsPreset(promoBps, freeThreshold, stockThreshold): "demo" | "cafe" | "custom"`
- `buildEconomicsConfigDto({ promoBps, platformFeeBps?, freeThreshold, stockThreshold, lastUpdateTx?, lastUpdateExplorerUrl? }): EconomicsConfigDTO`
- `formatWithdrawAssetAmount(asset, amountRaw): string`
- `formatOrderItemsLabel(items, fallback = "Custom Charge"): string`
- `normalizeMenuItem(input, fallbackId): MenuItemDTO`

### 2.3 Backward-Compatible Extensions to v1 DTOs
- **`BalancesDTO`:** adds optional `l1UsdcMicro?`, `l1UsdcFormatted?`, `l1NvdaxRaw?`, `l1NetxRaw?` so Customer Portfolio displays both Shielded ER balances and real Solana Devnet L1 balances.
- **`PosStateDataDTO` (alias `PosStateResponse`):** adds optional `shopName?`, `economics?`, `activeMerchantOrder?`.
- **`RewardPoolDTO`:** adds optional `estimatedFreeCoffeesCovered?`.
- **`ReceiptDTO`:** adds optional `orderId?`, `shopName?`.
- **`CheckoutDataDTO`:** adds optional `order?`.
- **`ProofOfWorkStackDTO` (alias `ProofOfWorkSummaryDTO`):** adds optional `merchantConfigExplorerUrl?`.
- **`ApiErrorCode` additions:** `ORDER_NOT_FOUND`, `ORDER_ALREADY_PAID`, `ORDER_EXPIRED`, `INSUFFICIENT_WITHDRAW_BALANCE`, `WITHDRAW_FAILED`.

---

## 3. v2 REST API Endpoints (7 New + 1 Updated)

### 3.1 `GET /api/merchant`
Hydrates the full Merchant Dashboard: live shop profile & menu, on-chain economics config, ER + L1 revenue balances, Reward Pool solvency, currently active QR order (if any), recent settled/pending orders, and Proof-of-Work metadata.

- **Auth / Cookie:** None required (reads shared merchant state + live ER/L1 on-chain accounts).
- **Response `200 OK` (`data: MerchantDashboardResponse`):**
```json
{
  "ok": true,
  "data": {
    "shop": {
      "shopName": "TapMaybe Cafe",
      "tagline": "Specialty coffee · Instant on-chain rewards",
      "menu": [
        {
          "id": 1,
          "slug": "iced-latte",
          "name": "Iced Latte",
          "subtitle": "House espresso & cold oat milk",
          "priceUsdcMicro": 5000000,
          "priceMicroUsdc": 5000000,
          "priceFormatted": "$5.00",
          "icon": "latte",
          "isDefault": true
        }
      ],
      "updatedAt": "2026-12-16T15:30:00.000Z"
    },
    "economics": {
      "preset": "demo",
      "promoBps": 400,
      "platformFeeBps": 100,
      "freeOddsPct": 35,
      "stockOddsPct": 35,
      "normalOddsPct": 30,
      "freeThreshold": 35,
      "stockThreshold": 70
    },
    "revenue": {
      "erMicroUsdc": 47500000,
      "erFormatted": "$47.50",
      "l1MicroUsdc": 12000000,
      "l1Formatted": "$12.00",
      "merchantWallet": "<MERCHANT_WALLET_PUBKEY>",
      "merchantUsdcAta": "<MERCHANT_USDC_ATA>",
      "totalSettledOrders": 10,
      "totalGrossVolumeMicroUsdc": 50000000,
      "totalGrossVolumeFormatted": "$50.00",
      "totalFreeRebatesCoveredCount": 3
    },
    "rewardPool": { "...": "RewardPoolDTO (+ estimatedFreeCoffeesCovered)" },
    "activeOrder": null,
    "recentOrders": [],
    "proofOfWork": { "...": "ProofOfWorkSummaryDTO" },
    "activeRail": "tee_per"
  }
}
```
- **Errors:** `503 RPC_UNAVAILABLE`.

---

### 3.2 `POST /api/merchant/config`
Updates the Merchant shop profile (`shopName`, `tagline`, `menu`) and/or submits a live on-chain `update_merchant_config` transaction to adjust VRF odds & promo BPS (`preset`, `promoBps`, `freeThreshold`, `stockThreshold`).

- **Validator:** `updateMerchantConfigRequestSchema` (`UpdateMerchantConfigRequest`)
- **Request Body:**
```json
{
  "shopName": "Solana Espresso Lab",
  "tagline": "Single-origin pour overs · MagicBlock PER rewards",
  "menu": [
    {
      "id": 1,
      "slug": "iced-latte",
      "name": "Iced Latte",
      "subtitle": "House espresso & cold oat milk",
      "priceMicroUsdc": 5000000,
      "icon": "latte",
      "isDefault": true
    }
  ],
  "preset": "cafe",
  "promoBps": 400,
  "freeThreshold": 2,
  "stockThreshold": 10
}
```
  - At least one field must be provided.
  - If `preset` is `"demo"` or `"cafe"` and explicit thresholds are omitted, backend resolves `(promoBps, freeThreshold, stockThreshold)` from `ECONOMICS_PRESETS[preset]`.
  - Enforces `0 <= promoBps <= 1500` and `0 <= freeThreshold <= stockThreshold <= 100`.
  - Menu accepts `1..12` items with unique lowercase kebab-case `slug`s and `priceMicroUsdc` in `[500_000, 250_000_000]`.
- **Response `200 OK` (`data: UpdateMerchantConfigResponse`):**
```json
{
  "ok": true,
  "data": {
    "dashboard": { "...": "MerchantDashboardResponse" },
    "onChainTx": "4nX8...9pQz",
    "explorerUrl": "https://explorer.solana.com/tx/4nX8...9pQz?cluster=devnet"
  }
}
```
  - `onChainTx` and `explorerUrl` are present whenever on-chain economics (`preset` / `promoBps` / `freeThreshold` / `stockThreshold`) were updated.
- **Errors:** `400 INVALID_REQUEST`, `503 RPC_UNAVAILABLE`.

---

### 3.3 `POST /api/merchant/pool`
Deposits additional tUSDC into the Merchant's on-chain Reward Pool vault so more 100% Free Rebates are covered.

- **Validator:** `fundPoolRequestSchema` (`FundPoolRequest`)
- **Request Body:**
```json
{
  "amountMicroUsdc": 50000000
}
```
  - Integer in `[500_000, 10_000_000_000]` (`$0.50` – `$10,000.00`).
- **Response `200 OK` (`data: FundPoolResponse`):**
```json
{
  "ok": true,
  "data": {
    "fundedMicroUsdc": 50000000,
    "txSignature": "3vK2...7rLp",
    "explorerUrl": "https://explorer.solana.com/tx/3vK2...7rLp?cluster=devnet",
    "rewardPool": { "...": "RewardPoolDTO" }
  }
}
```
- **Errors:** `400 INVALID_REQUEST`, `402 INSUFFICIENT_BALANCE`, `503 RPC_UNAVAILABLE`.

---

### 3.4 `POST /api/merchant/withdraw`
Withdraws settled Merchant USDC revenue from ER/L1 to any valid Solana Devnet destination wallet (`destinationWallet`).

- **Validator:** `merchantWithdrawRequestSchema` (`MerchantWithdrawRequest`)
- **Request Body:**
```json
{
  "amountMicroUsdc": 25000000,
  "destinationWallet": "7xK9...4mPq"
}
```
  - Omit `amountMicroUsdc` to withdraw the full available merchant revenue balance.
- **Response `200 OK` (`data: WithdrawResponse`):**
```json
{
  "ok": true,
  "data": {
    "asset": "USDC",
    "amountRaw": 25000000,
    "amountFormatted": "$25.00 USDC",
    "destinationWallet": "7xK9...4mPq",
    "txSignature": "5mR9...2xKt",
    "explorerUrl": "https://explorer.solana.com/tx/5mR9...2xKt?cluster=devnet",
    "method": "espl_withdraw",
    "revenue": { "...": "MerchantRevenueDTO" }
  }
}
```
- **Errors:** `400 INVALID_REQUEST`, `402 INSUFFICIENT_WITHDRAW_BALANCE`, `502 WITHDRAW_FAILED`, `503 RPC_UNAVAILABLE`.

---

### 3.5 `POST /api/orders`
Creates a live Merchant POS bill (from cart items and/or a custom dollar charge) and marks it as the active QR order for mobile or counter payment at `/pay/[orderId]`.

- **Validator:** `createOrderRequestSchema` (`CreateOrderRequest`)
- **Request Body:**
```json
{
  "items": [
    { "slug": "matcha", "name": "Matcha", "quantity": 2, "unitPriceMicroUsdc": 6000000 },
    { "slug": "croissant", "name": "Croissant", "quantity": 1, "unitPriceMicroUsdc": 4000000 }
  ],
  "label": "2x Matcha + Croissant",
  "expiresInSeconds": 900
}
```
  - Or custom charge: `{ "amountMicroUsdc": 12500000, "label": "Table 4 Tab" }`.
  - Requires either non-empty `items` or `amountMicroUsdc` (computed/explicit total must be within `$0.50`–`$250.00`).
- **Response `200 OK` / `201 Created` (`data: CreateOrderResponse`):**
```json
{
  "ok": true,
  "data": {
    "order": {
      "orderId": "ord_a1b2c3d4",
      "shopName": "TapMaybe Cafe",
      "label": "2x Matcha + Croissant",
      "items": [
        { "name": "Matcha", "quantity": 2, "unitPriceMicroUsdc": 6000000 },
        { "name": "Croissant", "quantity": 1, "unitPriceMicroUsdc": 4000000 }
      ],
      "amountMicroUsdc": 16000000,
      "amountFormatted": "$16.00",
      "status": "pending",
      "payPath": "/pay/ord_a1b2c3d4",
      "createdAt": "2026-12-16T15:35:00.000Z",
      "expiresAt": "2026-12-16T15:50:00.000Z"
    }
  }
}
```
- **Errors:** `400 INVALID_REQUEST`.

---

### 3.6 `GET /api/orders/[id]`
Fetches a live Merchant POS order by `orderId` for the Mobile QR Pay screen (`/pay/[orderId]`) and Merchant live payment polling. Automatically transitions past-deadline pending orders to `status: "expired"`.

- **Validator:** `orderIdParamSchema` (path param `id`)
- **Response `200 OK` (`data: GetOrderResponse`):**
```json
{
  "ok": true,
  "data": {
    "order": { "...": "MerchantOrderDTO" },
    "shopName": "TapMaybe Cafe",
    "rewardPool": { "...": "RewardPoolDTO" },
    "economics": { "...": "EconomicsConfigDTO" }
  }
}
```
- **Errors:** `400 INVALID_REQUEST`, `404 ORDER_NOT_FOUND`.

---

### 3.7 `POST /api/withdraw`
Withdraws Customer assets (`USDC`, `NVDAx`, or `NETx`) from their Shielded ER / Magic ATA balance to any real Solana Devnet L1 wallet (`destinationWallet`), returning the verifiable L1 Explorer link and refreshed `BalancesDTO`.

- **Validator:** `customerWithdrawRequestSchema` (`CustomerWithdrawRequest`)
- **Request Body:**
```json
{
  "asset": "NVDAx",
  "amountRaw": 3571,
  "destinationWallet": "7xK9...4mPq"
}
```
  - Omit `amountRaw` to withdraw the full available balance of `asset`.
  - `method` reflects the actual settlement rail used:
    - `"magic_ata_withdraw"` — eSPL Magic ATA / delegated stock withdrawal to L1 ATA
    - `"espl_withdraw"` — eSPL USDC withdrawal/undelegation to L1 ATA
    - `"l1_spl_transfer"` — direct Devnet L1 SPL transfer
- **Response `200 OK` (`data: WithdrawResponse`):**
```json
{
  "ok": true,
  "data": {
    "asset": "NVDAx",
    "amountRaw": 3571,
    "amountFormatted": "0.003571 NVDAx",
    "destinationWallet": "7xK9...4mPq",
    "txSignature": "2wP4...8jVn",
    "explorerUrl": "https://explorer.solana.com/tx/2wP4...8jVn?cluster=devnet",
    "method": "magic_ata_withdraw",
    "balances": { "...": "BalancesDTO (ER + L1 refreshed)" }
  }
}
```
- **Errors:** `400 INVALID_REQUEST`, `402 INSUFFICIENT_WITHDRAW_BALANCE`, `412 WALLET_NOT_ACTIVATED`, `429 RATE_LIMITED`, `502 WITHDRAW_FAILED`, `503 RPC_UNAVAILABLE`.

---

### 3.8 `POST /api/checkout` (Updated v1 + v2)
100% backward-compatible with v1 (`{ itemSlug, idempotencyKey }`) and extended for v2 custom Merchant orders and arbitrary amounts!

- **Validator:** `checkoutRequestSchema` (`CheckoutRequest`)
- **Request Body (one of `itemSlug`, `orderId`, or `customAmountMicroUsdc` is required):**
```json
// Mode 1 (v1 + custom catalog):
{ "itemSlug": "iced-latte", "idempotencyKey": "tap_1765891800123_9b2e" }

// Mode 2 (v2 Merchant QR Order via /pay/[orderId]):
{ "orderId": "ord_a1b2c3d4", "idempotencyKey": "tap_1765891800999_4c1a" }

// Mode 3 (v2 Direct Custom Charge):
{ "customAmountMicroUsdc": 12500000, "customLabel": "2x Matcha + Cookie", "idempotencyKey": "tap_1765891801234_7e8f" }
```
- **Resolution Precedence:**
  1. `orderId` → loads `MerchantOrderDTO`, verifies `status === "pending"` and not expired (returns `404 ORDER_NOT_FOUND`, `409 ORDER_ALREADY_PAID`, or `410 ORDER_EXPIRED`), charges `order.amountMicroUsdc`, executes on-chain `checkout_custom` (or standard checkout), marks the order `paid` with `paidAt` + `receipt`, and includes `order` in `CheckoutDataDTO`.
  2. `customAmountMicroUsdc` → charges exact custom micro-USDC amount (`$0.50`–`$250.00`) using `customLabel ?? "Custom Charge"`.
  3. `itemSlug` → resolves item from active Merchant menu (falling back to `MENU_CATALOG`) and executes on-chain checkout.
- **Response `200 OK` (`data: CheckoutDataDTO`):**
  Same v1 shape (`{ receipt, balances, pool }`) plus optional `order?: MerchantOrderDTO` when settling an `orderId`.
- **Errors:** All v1 codes (`400`, `402`, `409`, `412`, `429`, `503`, `504`) plus `404 ORDER_NOT_FOUND`, `409 ORDER_ALREADY_PAID`, `410 ORDER_EXPIRED`.

---

## 4. Parallel Wave 2 Integration Alignment (`be-eng` ↔ `fe-eng`)

| Track | Imports From `@tapmaybe/shared` | Implements |
|---|---|---|
| **`be-eng`** | All v2 DTO types, `ECONOMICS_PRESETS`, `MIN_CUSTOM_ORDER_MICRO_USDC`, `MAX_CUSTOM_ORDER_MICRO_USDC`, `MAX_PROMO_BPS`, `format.ts` helpers, and all v2 Zod request validators (`createOrderRequestSchema`, `updateMerchantConfigRequestSchema`, `fundPoolRequestSchema`, `customerWithdrawRequestSchema`, `merchantWithdrawRequestSchema`, `checkoutRequestSchema`, `orderIdParamSchema`). | `apps/web/src/app/api/merchant/{route,config/route,pool/route,withdraw/route}.ts`, `apps/web/src/app/api/orders/{route,[id]/route}.ts`, `apps/web/src/app/api/withdraw/route.ts`, updated `apps/web/src/app/api/{checkout,state}/route.ts`, and `apps/web/src/server/*`. |
| **`fe-eng`** | All v2 DTO types (`MerchantDashboardResponse`, `MerchantOrderDTO`, `EconomicsConfigDTO`, `MerchantShopProfile`, `WithdrawResponse`, `BalancesDTO`, `PosStateResponse`, etc.), `ECONOMICS_PRESETS`, `MENU_ITEM_ICONS`, and `format.ts` helpers. | Typed client methods in `apps/web/src/lib/api.ts`, Merchant Dashboard (`/merchant`), Mobile QR Pay (`/pay/[orderId]`), Customer Portfolio L1 Withdraw UI, and live Merchant order badge on Customer POS (`/`). |
