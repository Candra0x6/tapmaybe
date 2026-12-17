# TapMaybe — Frozen Shared Types & REST API Contract

> **Shared Package:** `@tapmaybe/shared` (`packages/shared/src/types.ts`, `constants.ts`, `format.ts`)  
> **API Host:** Unified Next.js 15 App Router Route Handlers (`apps/web/src/app/api/*`, Node.js runtime — never Edge runtime)  
> **Owners:** `architect` (`packages/shared/`) · `be-eng` (`apps/web/src/app/api/*`, `apps/web/src/server/*`) · `fe-eng` (client consumer)  
> **Status:** Frozen Contract (Phase 1B Exit Gate)

---

## 1. Frozen TypeScript Domain Types (`packages/shared/src/types.ts`)

All monetary USD/USDC figures are represented as **safe integer micro-units** (`1 USD = 1_000_000` micro-USDC, 6 decimals). All fractional stock token balances (`NVDAx`, `NETx`) are 6-decimal base units (`number`, safely `< Number.MAX_SAFE_INTEGER`).

```ts
export type MenuItemSlug = "iced-latte" | "matcha" | "croissant";
export type MenuItemId = 1 | 2 | 3;

export type SessionMode = "demo" | "wallet";

export type ExecutionRail = "tee_per" | "er_asia" | "devnet_l1";

export type OutcomeKind =
  | "free_rebate"
  | "stock_nvdax"
  | "stock_netx"
  | "normal_paid";

export type StockSymbol = "NVDAx" | "NETx";

export type ExplorerProofStatus = "committing" | "committed" | "er_only";

export interface MenuItemDTO {
  id: MenuItemId;
  slug: MenuItemSlug;
  name: string;
  subtitle: string;
  priceUsdcMicro: number; // 5_000_000 | 6_000_000 | 4_000_000
  isDefault: boolean;     // true for iced-latte
}

export interface StockHoldingDTO {
  symbol: StockSymbol;
  companyName: "NVIDIA Corp." | "Cloudflare, Inc.";
  mint: string;
  amountRaw: number;             // 6-decimal base units
  usdValueMicro: number;         // computed against referencePriceUsdMicro
  referencePriceUsdMicro: number;// 140_000_000 (NVDAx) | 115_000_000 (NETx)
  ataAddress: string;
  isMagicAta: boolean;
}

export interface BalancesDTO {
  usdcMicro: number;
  usdcMint: string;
  holdings: {
    nvdax: StockHoldingDTO;
    netx: StockHoldingDTO;
  };
}

export interface SessionInfoDTO {
  sessionId: string;
  mode: SessionMode;
  walletAddress: string;           // Assigned Demo Card pubkey OR connected external wallet pubkey
  checkoutSessionPda: string;
  isShieldedReady: boolean;        // true immediately for Demo Card; true for Wallet after 1-time activate
  needsWalletActivation: boolean;  // true only for connected external wallet before 1-time activate
  topUpAmountUsdcMicro: number;    // 25_000_000 ($25.00)
  maxBalanceUsdcMicro: number;     // 250_000_000 ($250.00)
  topUpsRemainingInWindow: number; // max 5 per 5 min
  totalTaps: number;
}

export interface RewardPoolDTO {
  balanceUsdcMicro: number;
  promoBps: number;                 // 400 (4.00%)
  platformFeeBps: number;           // 100 (1.00%)
  stockBonusValueMicroUsd: number;  // 500_000 ($0.50)
  odds: {
    freePct: number;                // 35
    stockPct: number;               // 35
    normalPct: number;              // 30
    isDemoOdds: boolean;            // true
  };
  stats: {
    totalCheckouts: number;
    totalFreeWins: number;
    totalStockNvdaxWins: number;
    totalStockNetxWins: number;
    totalNormalPaids: number;
    totalRebatesPaidUsdcMicro: number;
    totalPromoInflowUsdcMicro: number;
    totalFeesCollectedUsdcMicro: number;
    totalMerchantNetUsdcMicro: number;
  };
}

export interface ReceiptAccountingDTO {
  itemPriceUsdcMicro: number;
  buyerPaidUsdcMicro: number;       // 0 on free_rebate; itemPriceUsdcMicro on stock/normal
  rebateUsdcMicro: number;          // itemPriceUsdcMicro on free_rebate; 0 otherwise
  promoToPoolUsdcMicro: number;     // 0 on free_rebate; 4% on stock/normal
  platformFeeUsdcMicro: number;     // 1% on all branches
  merchantGrossUsdcMicro: number;   // 100% of itemPriceUsdcMicro
  merchantNetUsdcMicro: number;     // 99% on free_rebate; 95% on stock/normal
  poolDeltaUsdcMicro: number;       // -itemPriceUsdcMicro on free_rebate; +promoToPoolUsdcMicro otherwise
}

export interface ReceiptStockRewardDTO {
  symbol: StockSymbol;
  companyName: "NVIDIA Corp." | "Cloudflare, Inc.";
  mint: string;
  amountRaw: number;
  usdValueMicro: number;            // 500_000 ($0.50)
  destinationAta: string;
  viaMagicAta: boolean;
  magicAtaCreatedNow: boolean;      // true if ix 36 created zero-rent Magic ATA during this tap
  magicAtaTxSignature: string | null;
}

export interface ReceiptVrfProofDTO {
  roll: number;                     // 0..=99
  randomnessHex: string;            // 64 lowercase hex chars (32 bytes)
  queueAddress: string;
  settledSlot: number;
}

export interface ReceiptTelemetryDTO {
  executionRail: ExecutionRail;
  isShieldedTee: boolean;
  totalLatencyMs: number;           // Real measured end-to-end ms
  checkoutTxMs: number;
  vrfFulfillMs: number;
  stockSettleMs: number;
  stateSyncMs: number;
}

export interface ReceiptProofLinksDTO {
  erCheckoutTxSignature: string;
  checkoutSessionPda: string;
  l1CommitSignature: string | null;
  explorerStatus: ExplorerProofStatus;
  explorerUrl: string;              // Upgrades from PDA URL -> L1 Commit TX URL once committed
}

export interface ReceiptDTO {
  id: string;                       // e.g. "rcpt_0042_8f3a1c"
  receiptNumber: string;            // e.g. "#TM-0042"
  orderNonce: number;
  createdAtIso: string;
  buyerWallet: string;
  mode: SessionMode;
  itemId: MenuItemId;
  itemSlug: MenuItemSlug;
  itemName: string;
  outcome: OutcomeKind;
  accounting: ReceiptAccountingDTO;
  stockReward: ReceiptStockRewardDTO | null;
  vrf: ReceiptVrfProofDTO;
  telemetry: ReceiptTelemetryDTO;
  proof: ReceiptProofLinksDTO;
}

export interface ProofOfWorkStackDTO {
  cluster: "devnet";
  executionRail: ExecutionRail;
  isShieldedTee: boolean;
  validatorIdentity: string;
  teeAttestationVerified: boolean;
  teeAttestationCheckedAtIso: string | null;
  programId: string;
  programExplorerUrl: string;
  relayerWallet: string;
  relayerExplorerUrl: string;
  platformFeeAccount: string;       // Fee Vault owner registered on build.magicblock.app
  feeVaultAta: string;
  feeVaultExplorerUrl: string;
  rewardPoolPda: string;
  rewardPoolExplorerUrl: string;
  merchantConfigPda: string;
  mints: {
    usdc: string;
    nvdax: string;
    netx: string;
  };
}

export interface ApiErrorBody {
  ok: false;
  error: {
    code: ApiErrorCode;
    message: string;
    retryable: boolean;
    details?: Record<string, unknown>;
  };
}

export type ApiErrorCode =
  | "INVALID_REQUEST"
  | "INSUFFICIENT_BALANCE"
  | "RATE_LIMITED"
  | "BALANCE_CAP_REACHED"
  | "CHECKOUT_IN_FLIGHT"
  | "WALLET_NOT_ACTIVATED"
  | "WALLET_SIGNATURE_INVALID"
  | "VRF_TIMEOUT"
  | "RECEIPT_NOT_FOUND"
  | "RPC_UNAVAILABLE"
  | "INTERNAL_ERROR";
```

### Frozen Shared Menu & Asset Constants (`packages/shared/src/constants.ts`)

```ts
export const MENU_CATALOG: readonly MenuItemDTO[] = [
  {
    id: 1,
    slug: "iced-latte",
    name: "Iced Latte",
    subtitle: "House espresso & cold oat milk",
    priceUsdcMicro: 5_000_000,
    isDefault: true,
  },
  {
    id: 2,
    slug: "matcha",
    name: "Matcha",
    subtitle: "Ceremonial Uji green tea",
    priceUsdcMicro: 6_000_000,
    isDefault: false,
  },
  {
    id: 3,
    slug: "croissant",
    name: "Croissant",
    subtitle: "Flaky French butter pastry",
    priceUsdcMicro: 4_000_000,
    isDefault: false,
  },
] as const;

export const STOCK_METADATA = {
  NVDAx: {
    symbol: "NVDAx" as const,
    companyName: "NVIDIA Corp." as const,
    decimals: 6,
    referencePriceUsdMicro: 140_000_000,
    payoutRaw: 3_571, // ~$0.50
  },
  NETx: {
    symbol: "NETx" as const,
    companyName: "Cloudflare, Inc." as const,
    decimals: 6,
    referencePriceUsdMicro: 115_000_000,
    payoutRaw: 4_347, // ~$0.50
  },
} as const;
```

---

## 2. Session Cookie & Common Conventions

- **Cookie Name:** `tapmaybe_sid` (`HttpOnly; Path=/; SameSite=Lax; Max-Age=86400`; adds `Secure` when `NODE_ENV === "production"`).
- **Encoding:** `<sessionId>.<hmacSha256Hex>` verified server-side on every request. Invalid or absent cookies transparently provision a fresh Judge Demo Session on `GET /api/state` or `POST /api/session`.
- **Content-Type:** All requests and responses use `application/json; charset=utf-8`.
- **Caching:** Every API route returns `Cache-Control: no-store, max-age=0`.
- **Success Envelope:** `{ "ok": true, "data": { ... } }`.
- **Error Envelope:** `ApiErrorBody` (`{ "ok": false, "error": { code, message, retryable, details? } }`).

---

## 3. REST API Endpoint Specifications (All 6 Frozen Endpoints)

### 3.1 `GET /api/health`

Live health probe for Solana Devnet, MagicBlock TEE/ER/VRF status, Intel TDX attestation, pool solvency, and Proof-of-Work addresses. Safe to call without cookies.

**Response `200 OK`:**
```json
{
  "ok": true,
  "data": {
    "status": "healthy",
    "timestampIso": "2026-12-16T13:30:00.000Z",
    "activeRail": "tee_per",
    "rails": {
      "tee_per": {
        "healthy": true,
        "rpcLatencyMs": 198,
        "vrfOracleReady": true,
        "teeAttestationVerified": true,
        "validatorIdentity": "MTEWGuqxUpYZGFJQcp8tLN7x5v9BSeoFHYWQQ3n3xzo"
      },
      "er_asia": {
        "healthy": true,
        "rpcLatencyMs": 149,
        "vrfOracleReady": true,
        "validatorIdentity": "MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57"
      },
      "devnet_l1": {
        "healthy": true,
        "rpcLatencyMs": 215,
        "vrfOracleReady": true
      }
    },
    "vaultSolvent": {
      "relayerSol": 4.82,
      "rewardPoolUsdcMicro": 500000000,
      "faucetUsdcMicro": 9850000000,
      "nvdaxVaultRaw": 4985716,
      "netxVaultRaw": 4991306
    },
    "demoPool": {
      "totalCards": 16,
      "activeSessions": 2
    },
    "proofOfWork": {
      "programId": "<DEPLOYED_PROGRAM_ID>",
      "relayerWallet": "<RELAYER_PUBKEY>",
      "platformFeeAccount": "<FEE_VAULT_OWNER_PUBKEY>"
    }
  }
}
```

**Status Codes:** `200` (`status: "healthy" | "degraded"`), `503` (`RPC_UNAVAILABLE` if all 3 rails are unreachable).

---

### 3.2 `GET /api/state`

Primary single-request hydration endpoint called on initial page load and wallet switch. Automatically provisions an isolated Judge Demo Card (`$25.00 tUSDC`) and sets `Set-Cookie: tapmaybe_sid=...` if no valid session cookie exists.

**Optional Query Params:**
- `wallet=<base58_pubkey>` — If provided alongside an active wallet session, returns that wallet's live balances & activation status.

**Response `200 OK`:**
```json
{
  "ok": true,
  "data": {
    "session": {
      "sessionId": "sess_a7f3c912",
      "mode": "demo",
      "walletAddress": "DemoCardPubkey111111111111111111111111111111",
      "checkoutSessionPda": "SessionPda1111111111111111111111111111111111",
      "isShieldedReady": true,
      "needsWalletActivation": false,
      "topUpAmountUsdcMicro": 25000000,
      "maxBalanceUsdcMicro": 250000000,
      "topUpsRemainingInWindow": 5,
      "totalTaps": 0
    },
    "balances": {
      "usdcMicro": 25000000,
      "usdcMint": "<TUSDC_MINT>",
      "holdings": {
        "nvdax": {
          "symbol": "NVDAx",
          "companyName": "NVIDIA Corp.",
          "mint": "<NVDAX_MINT>",
          "amountRaw": 0,
          "usdValueMicro": 0,
          "referencePriceUsdMicro": 140000000,
          "ataAddress": "<BUYER_NVDAX_ATA>",
          "isMagicAta": false
        },
        "netx": {
          "symbol": "NETx",
          "companyName": "Cloudflare, Inc.",
          "mint": "<NETX_MINT>",
          "amountRaw": 0,
          "usdValueMicro": 0,
          "referencePriceUsdMicro": 115000000,
          "ataAddress": "<BUYER_NETX_ATA>",
          "isMagicAta": false
        }
      }
    },
    "pool": {
      "balanceUsdcMicro": 500000000,
      "promoBps": 400,
      "platformFeeBps": 100,
      "stockBonusValueMicroUsd": 500000,
      "odds": { "freePct": 35, "stockPct": 35, "normalPct": 30, "isDemoOdds": true },
      "stats": {
        "totalCheckouts": 12,
        "totalFreeWins": 4,
        "totalStockNvdaxWins": 3,
        "totalStockNetxWins": 2,
        "totalNormalPaids": 3,
        "totalRebatesPaidUsdcMicro": 20000000,
        "totalPromoInflowUsdcMicro": 1600000,
        "totalFeesCollectedUsdcMicro": 600000,
        "totalMerchantNetUsdcMicro": 57800000
      }
    },
    "menu": [
      { "id": 1, "slug": "iced-latte", "name": "Iced Latte", "subtitle": "House espresso & cold oat milk", "priceUsdcMicro": 5000000, "isDefault": true },
      { "id": 2, "slug": "matcha", "name": "Matcha", "subtitle": "Ceremonial Uji green tea", "priceUsdcMicro": 6000000, "isDefault": false },
      { "id": 3, "slug": "croissant", "name": "Croissant", "subtitle": "Flaky French butter pastry", "priceUsdcMicro": 4000000, "isDefault": false }
    ],
    "recentReceipts": [],
    "proofOfWork": {
      "cluster": "devnet",
      "executionRail": "tee_per",
      "isShieldedTee": true,
      "validatorIdentity": "MTEWGuqxUpYZGFJQcp8tLN7x5v9BSeoFHYWQQ3n3xzo",
      "teeAttestationVerified": true,
      "teeAttestationCheckedAtIso": "2026-12-16T13:25:00.000Z",
      "programId": "<PROGRAM_ID>",
      "programExplorerUrl": "https://explorer.solana.com/address/<PROGRAM_ID>?cluster=devnet",
      "relayerWallet": "<RELAYER_PUBKEY>",
      "relayerExplorerUrl": "https://explorer.solana.com/address/<RELAYER_PUBKEY>?cluster=devnet",
      "platformFeeAccount": "<FEE_VAULT_OWNER_PUBKEY>",
      "feeVaultAta": "<FEE_VAULT_ATA>",
      "feeVaultExplorerUrl": "https://explorer.solana.com/address/<FEE_VAULT_OWNER_PUBKEY>?cluster=devnet",
      "rewardPoolPda": "<REWARD_POOL_PDA>",
      "rewardPoolExplorerUrl": "https://explorer.solana.com/address/<REWARD_POOL_PDA>?cluster=devnet",
      "merchantConfigPda": "<MERCHANT_CONFIG_PDA>",
      "mints": {
        "usdc": "<TUSDC_MINT>",
        "nvdax": "<NVDAX_MINT>",
        "netx": "<NETX_MINT>"
      }
    }
  }
}
```

**Status Codes:** `200 OK`, `503 RPC_UNAVAILABLE`.

---

### 3.3 `POST /api/session`

Manages Judge Demo Session initialization/reset and optional external Connected Wallet binding & 1-time Shielded Card activation.

**Request Body Variants:**
```ts
export type SessionRequest =
  | { action: "init_demo" }
  | { action: "reset_demo" }
  | { action: "switch_to_demo" }
  | { action: "connect_wallet"; walletAddress: string }
  | { action: "prepare_wallet_activate"; walletAddress: string }
  | {
      action: "confirm_wallet_activate";
      walletAddress: string;
      signedL1TxBase64: string;
      signedErApproveTxBase64?: string;
    };
```

**Behavior & Responses (`200 OK`):**
- **`init_demo` / `reset_demo` / `switch_to_demo`:** Assigns or resets the Demo Card back to `$25.00 tUSDC`, sets `tapmaybe_sid` cookie, returns the exact same payload shape as `GET /api/state`.
- **`connect_wallet`:** Validates base58 `walletAddress`, switches active cookie context to `mode: "wallet"`, checks on-chain whether `CheckoutSession` + delegated `tUSDC` eATA + relayer `session_delegate` are already active, and returns the exact `GET /api/state` payload shape (`needsWalletActivation: true | false`).
- **`prepare_wallet_activate`:** Mints `$25.00 tUSDC` to the user's L1 ATA if their balance is `$0`, builds an unsigned L1 onboarding transaction (`init_session(session_delegate = relayer)` + `delegate_session` + `delegateSpl` via Private Payments API / SDK) plus optional ER `spl_token::approve` transaction so the user signs once in Phantom/Solflare:
  ```json
  {
    "ok": true,
    "data": {
      "walletAddress": "7xK9...4mPq",
      "l1TransactionBase64": "<base64_unsigned_tx>",
      "erApproveTransactionBase64": "<base64_unsigned_er_tx>",
      "validatorIdentity": "MTEWGuqxUpYZGFJQcp8tLN7x5v9BSeoFHYWQQ3n3xzo",
      "seededUsdcMicro": 25000000
    }
  }
  ```
- **`confirm_wallet_activate`:** Submits the user-signed L1 activation tx (and ER approve tx once delegation reflects), verifies `isShieldedReady === true`, and returns the full `GET /api/state` payload shape!

**Status Codes:** `200 OK`, `400 INVALID_REQUEST`, `400 WALLET_SIGNATURE_INVALID`, `503 RPC_UNAVAILABLE`.

---

### 3.4 `POST /api/topup`

1-click `+ Top Up Test USDC` refill (`+$25.00 tUSDC`) for either the active Judge Demo Card (instant `~180 ms` ER transfer) or an optional Connected Wallet.

**Request Body:**
```json
{
  "walletAddress": null
}
```
*(Optional `walletAddress`: omit or `null` to top up the active session's Demo Card; pass connected wallet pubkey when in `mode: "wallet"`.)*

**Response `200 OK`:**
```json
{
  "ok": true,
  "data": {
    "creditedUsdcMicro": 25000000,
    "newBalanceUsdcMicro": 50000000,
    "txSignature": "5xJ9k...2mPq",
    "executionRail": "tee_per",
    "latencyMs": 184,
    "topUpsRemainingInWindow": 4
  }
}
```

**Status Codes:**
- `200 OK` — Credited cleanly.
- `400 INVALID_REQUEST` — Malformed wallet address.
- `409 BALANCE_CAP_REACHED` — Current balance is already `>= $250.00 tUSDC`.
- `429 RATE_LIMITED` — Exceeded `5` top-ups in `5 minutes` (includes `details.retryAfterSeconds`).
- `503 RPC_UNAVAILABLE` — Devnet/ER unreachable.

---

### 3.5 `POST /api/checkout`

Executes a complete sub-second shielded coffee tap: locks `tUSDC` in escrow, triggers Free Ephemeral VRF (`#[vrf_callback]`), settles Branch A / B / C (plus atomic eSPL ix `36` + `settle_stock_bonus` on a buyer's first stock win), returns the full `ReceiptDTO` + updated `BalancesDTO` + updated `RewardPoolDTO`, and kicks off non-blocking L1 `commit_receipt`.

**Request Body:**
```json
{
  "itemSlug": "iced-latte",
  "idempotencyKey": "tap_1765891800123_9b2e"
}
```
- `itemSlug`: `"iced-latte" | "matcha" | "croissant"` (required).
- `idempotencyKey`: client-generated UUID/token (required, `8..64` chars). Re-sending the same `idempotencyKey` within 60 seconds returns the cached receipt instead of double-charging!

**Response `200 OK`:**
```json
{
  "ok": true,
  "data": {
    "receipt": {
      "id": "rcpt_0042_8f3a1c",
      "receiptNumber": "#TM-0042",
      "orderNonce": 42,
      "createdAtIso": "2026-12-16T13:31:12.410Z",
      "buyerWallet": "DemoCardPubkey111111111111111111111111111111",
      "mode": "demo",
      "itemId": 1,
      "itemSlug": "iced-latte",
      "itemName": "Iced Latte",
      "outcome": "stock_nvdax",
      "accounting": {
        "itemPriceUsdcMicro": 5000000,
        "buyerPaidUsdcMicro": 5000000,
        "rebateUsdcMicro": 0,
        "promoToPoolUsdcMicro": 200000,
        "platformFeeUsdcMicro": 50000,
        "merchantGrossUsdcMicro": 5000000,
        "merchantNetUsdcMicro": 4750000,
        "poolDeltaUsdcMicro": 200000
      },
      "stockReward": {
        "symbol": "NVDAx",
        "companyName": "NVIDIA Corp.",
        "mint": "<NVDAX_MINT>",
        "amountRaw": 3571,
        "usdValueMicro": 500000,
        "destinationAta": "<BUYER_NVDAX_MAGIC_ATA>",
        "viaMagicAta": true,
        "magicAtaCreatedNow": true,
        "magicAtaTxSignature": "3vR8...9kLp"
      },
      "vrf": {
        "roll": 48,
        "randomnessHex": "9f2a4c71d803e4b2c1a9f7045238b1e67c90d4a2f18e3b5c7d20a14e8f6b9012",
        "queueAddress": "5hBR571xnXppuCPveTrctfTU7tJLSN94nq7kv7FRK5Tc",
        "settledSlot": 531610294
      },
      "telemetry": {
        "executionRail": "tee_per",
        "isShieldedTee": true,
        "totalLatencyMs": 582,
        "checkoutTxMs": 204,
        "vrfFulfillMs": 196,
        "stockSettleMs": 148,
        "stateSyncMs": 34
      },
      "proof": {
        "erCheckoutTxSignature": "2mK7...4pQx",
        "checkoutSessionPda": "SessionPda1111111111111111111111111111111111",
        "l1CommitSignature": null,
        "explorerStatus": "committing",
        "explorerUrl": "https://explorer.solana.com/address/SessionPda1111111111111111111111111111111111?cluster=devnet"
      }
    },
    "balances": {
      "usdcMicro": 20000000,
      "usdcMint": "<TUSDC_MINT>",
      "holdings": {
        "nvdax": {
          "symbol": "NVDAx",
          "companyName": "NVIDIA Corp.",
          "mint": "<NVDAX_MINT>",
          "amountRaw": 3571,
          "usdValueMicro": 500000,
          "referencePriceUsdMicro": 140000000,
          "ataAddress": "<BUYER_NVDAX_MAGIC_ATA>",
          "isMagicAta": true
        },
        "netx": {
          "symbol": "NETx",
          "companyName": "Cloudflare, Inc.",
          "mint": "<NETX_MINT>",
          "amountRaw": 0,
          "usdValueMicro": 0,
          "referencePriceUsdMicro": 115000000,
          "ataAddress": "<BUYER_NETX_ATA>",
          "isMagicAta": false
        }
      }
    },
    "pool": {
      "balanceUsdcMicro": 500200000,
      "promoBps": 400,
      "platformFeeBps": 100,
      "stockBonusValueMicroUsd": 500000,
      "odds": { "freePct": 35, "stockPct": 35, "normalPct": 30, "isDemoOdds": true },
      "stats": {
        "totalCheckouts": 13,
        "totalFreeWins": 4,
        "totalStockNvdaxWins": 4,
        "totalStockNetxWins": 2,
        "totalNormalPaids": 3,
        "totalRebatesPaidUsdcMicro": 20000000,
        "totalPromoInflowUsdcMicro": 1800000,
        "totalFeesCollectedUsdcMicro": 650000,
        "totalMerchantNetUsdcMicro": 62550000
      }
    }
  }
}
```

**Status Codes:**
- `200 OK` — Checkout fulfilled on-chain with verified VRF outcome.
- `400 INVALID_REQUEST` — Unknown `itemSlug` or missing/invalid `idempotencyKey`.
- `402 INSUFFICIENT_BALANCE` — Buyer `usdcMicro < item.priceUsdcMicro` (frontend pulses `+ Top Up Test USDC` corner pill).
- `409 CHECKOUT_IN_FLIGHT` — Another checkout is already processing for this session (`retryable: true`).
- `412 WALLET_NOT_ACTIVATED` — Connected external wallet has not run 1-time Shielded Card activation yet.
- `429 RATE_LIMITED` — Exceeded `30` taps in `5 minutes`.
- `504 VRF_TIMEOUT` — VRF oracle did not fulfill within `8,000 ms` (`retryable: true`; backend schedules `cancel_stale_checkout` refund automatically so buyer funds are never trapped).
- `503 RPC_UNAVAILABLE` — All execution rails temporarily unreachable.

---

### 3.6 `GET /api/receipt/:id`

Fetches a receipt by its `id` (`rcpt_...`), returning live updated `proof.explorerStatus`, `proof.l1CommitSignature`, and `proof.explorerUrl`. Frontend polls this endpoint every `500 ms` (up to 16 attempts / `8 s`) whenever `proof.explorerStatus === "committing"` so the receipt QR code & `"Verify VRF on Explorer ↗"` button seamlessly upgrade to the finalized Solana Devnet L1 transaction link.

**Response `200 OK`:**
```json
{
  "ok": true,
  "data": {
    "receipt": {
      "id": "rcpt_0042_8f3a1c",
      "receiptNumber": "#TM-0042",
      "orderNonce": 42,
      "createdAtIso": "2026-12-16T13:31:12.410Z",
      "buyerWallet": "DemoCardPubkey111111111111111111111111111111",
      "mode": "demo",
      "itemId": 1,
      "itemSlug": "iced-latte",
      "itemName": "Iced Latte",
      "outcome": "stock_nvdax",
      "accounting": {
        "itemPriceUsdcMicro": 5000000,
        "buyerPaidUsdcMicro": 5000000,
        "rebateUsdcMicro": 0,
        "promoToPoolUsdcMicro": 200000,
        "platformFeeUsdcMicro": 50000,
        "merchantGrossUsdcMicro": 5000000,
        "merchantNetUsdcMicro": 4750000,
        "poolDeltaUsdcMicro": 200000
      },
      "stockReward": {
        "symbol": "NVDAx",
        "companyName": "NVIDIA Corp.",
        "mint": "<NVDAX_MINT>",
        "amountRaw": 3571,
        "usdValueMicro": 500000,
        "destinationAta": "<BUYER_NVDAX_MAGIC_ATA>",
        "viaMagicAta": true,
        "magicAtaCreatedNow": true,
        "magicAtaTxSignature": "3vR8...9kLp"
      },
      "vrf": {
        "roll": 48,
        "randomnessHex": "9f2a4c71d803e4b2c1a9f7045238b1e67c90d4a2f18e3b5c7d20a14e8f6b9012",
        "queueAddress": "5hBR571xnXppuCPveTrctfTU7tJLSN94nq7kv7FRK5Tc",
        "settledSlot": 531610294
      },
      "telemetry": {
        "executionRail": "tee_per",
        "isShieldedTee": true,
        "totalLatencyMs": 582,
        "checkoutTxMs": 204,
        "vrfFulfillMs": 196,
        "stockSettleMs": 148,
        "stateSyncMs": 34
      },
      "proof": {
        "erCheckoutTxSignature": "2mK7...4pQx",
        "checkoutSessionPda": "SessionPda1111111111111111111111111111111111",
        "l1CommitSignature": "4xP9...k8Qm",
        "explorerStatus": "committed",
        "explorerUrl": "https://explorer.solana.com/tx/4xP9...k8Qm?cluster=devnet"
      }
    }
  }
}
```

**Status Codes:** `200 OK`, `404 RECEIPT_NOT_FOUND`.

---

## 4. Parallel Wave 2.2 Integration Contract (`be-eng` ↔ `fe-eng`)

- **`fe-eng`** imports ALL types and menu/stock constants exclusively from `@tapmaybe/shared` (`packages/shared/src/index.ts`) and calls ONLY the 6 endpoints defined above via `apps/web/src/lib/api-client.ts`.
- **`be-eng`** implements ONLY those 6 App Router routes under `apps/web/src/app/api/` delegating to `apps/web/src/server/`, returning exact response envelopes matching this contract.
- **No Uncontracted Fields:** Any breaking change to `packages/shared/src/types.ts` requires `architect` sign-off and simultaneous update to this document.
