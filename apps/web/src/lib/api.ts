import {
  solanaAddressSchema,
  type ApiErrorBody,
  type ApiErrorCode,
  type ApiResponse,
  type CheckoutDataDTO,
  type CheckoutRequest,
  type CreateOrderRequest,
  type CreateOrderResponse,
  type CreatePaymentLinkRequest,
  type CreatePaymentLinkResponse,
  type CustomerWithdrawRequest,
  type FundPoolRequest,
  type FundPoolResponse,
  type GetOrderResponse,
  type GetPaymentLinkResponse,
  type HealthDataDTO,
  type ListPaymentLinksResponse,
  type MerchantDashboardResponse,
  type MerchantWithdrawRequest,
  type PosStateDataDTO,
  type PrepareWalletActivateDataDTO,
  type ReceiptLookupDataDTO,
  type SessionRequest,
  type TopUpDataDTO,
  type TopUpRequest,
  type UpdateMerchantConfigRequest,
  type UpdateMerchantConfigResponse,
  type UpdatePaymentLinkRequest,
  type UpdatePaymentLinkResponse,
  type WithdrawResponse,
} from "@tapmaybe/shared";

export type ApiErrorResponse = ApiErrorBody;

export class ApiClientError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  readonly retryable: boolean;
  readonly details?: Record<string, unknown>;

  constructor(params: {
    code: ApiErrorCode;
    message: string;
    status: number;
    retryable: boolean;
    details?: Record<string, unknown>;
  }) {
    super(params.message);
    this.name = "ApiClientError";
    this.code = params.code;
    this.status = params.status;
    this.retryable = params.retryable;
    this.details = params.details;
  }
}

export function isApiClientError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError;
}

function parseErrorBody(raw: unknown): ApiErrorResponse | null {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as Partial<ApiErrorResponse>;
  if (
    candidate.ok === false &&
    candidate.error &&
    typeof candidate.error === "object" &&
    typeof candidate.error.code === "string" &&
    typeof candidate.error.message === "string"
  ) {
    return candidate as ApiErrorResponse;
  }
  return null;
}

async function requestJson<T>(
  url: string,
  init: RequestInit = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      credentials: "include",
      cache: "no-store",
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(init.headers ?? {}),
      },
    });
  } catch {
    throw new ApiClientError({
      code: "RPC_UNAVAILABLE",
      message: "Unable to reach the TapMaybe checkout server. Check your connection and retry.",
      status: 0,
      retryable: true,
    });
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  const parsedError = parseErrorBody(payload);
  if (parsedError) {
    throw new ApiClientError({
      code: parsedError.error.code,
      message: parsedError.error.message,
      status: response.status,
      retryable: Boolean(parsedError.error.retryable),
      details: parsedError.error.details,
    });
  }

  if (!response.ok) {
    throw new ApiClientError({
      code: response.status === 503 ? "RPC_UNAVAILABLE" : "INTERNAL_ERROR",
      message: `Checkout service returned HTTP ${response.status}. Please retry.`,
      status: response.status,
      retryable: response.status >= 500 || response.status === 429,
    });
  }

  const envelope = payload as Partial<ApiResponse<T>> | null;
  if (!envelope || envelope.ok !== true || !("data" in envelope)) {
    throw new ApiClientError({
      code: "INTERNAL_ERROR",
      message: "Unexpected response format from checkout service.",
      status: response.status,
      retryable: true,
    });
  }

  return envelope.data as T;
}

// ---------------------------------------------------------------------------
// Frozen REST Endpoints (docs/contracts/API_CONTRACT.md §3)
// ---------------------------------------------------------------------------

/** 3.1 GET /api/health */
export function fetchHealth(signal?: AbortSignal): Promise<HealthDataDTO> {
  return requestJson<HealthDataDTO>("/api/health", {
    method: "GET",
    signal,
  });
}

/** 3.2 GET /api/state */
export function fetchPosState(
  wallet?: string,
  signal?: AbortSignal,
): Promise<PosStateDataDTO> {
  const query = wallet ? `?wallet=${encodeURIComponent(wallet)}` : "";
  return requestJson<PosStateDataDTO>(`/api/state${query}`, {
    method: "GET",
    signal,
  });
}

/** 3.3 POST /api/session (generic) */
export function postSession(
  payload: SessionRequest,
): Promise<PosStateDataDTO | PrepareWalletActivateDataDTO> {
  return requestJson<PosStateDataDTO | PrepareWalletActivateDataDTO>(
    "/api/session",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

export function initDemoSession(): Promise<PosStateDataDTO> {
  return requestJson<PosStateDataDTO>("/api/session", {
    method: "POST",
    body: JSON.stringify({ action: "init_demo" } satisfies SessionRequest),
  });
}

export function resetDemoSession(): Promise<PosStateDataDTO> {
  return requestJson<PosStateDataDTO>("/api/session", {
    method: "POST",
    body: JSON.stringify({ action: "reset_demo" } satisfies SessionRequest),
  });
}

export function switchToDemoSession(): Promise<PosStateDataDTO> {
  return requestJson<PosStateDataDTO>("/api/session", {
    method: "POST",
    body: JSON.stringify({ action: "switch_to_demo" } satisfies SessionRequest),
  });
}

export function connectWalletSession(
  walletAddress: string,
): Promise<PosStateDataDTO> {
  return requestJson<PosStateDataDTO>("/api/session", {
    method: "POST",
    body: JSON.stringify({
      action: "connect_wallet",
      walletAddress,
    } satisfies SessionRequest),
  });
}

export function prepareWalletActivate(
  walletAddress: string,
): Promise<PrepareWalletActivateDataDTO> {
  return requestJson<PrepareWalletActivateDataDTO>("/api/session", {
    method: "POST",
    body: JSON.stringify({
      action: "prepare_wallet_activate",
      walletAddress,
    } satisfies SessionRequest),
  });
}

export function confirmWalletActivate(params: {
  walletAddress: string;
  signedL1TxBase64: string;
  signedErApproveTxBase64?: string;
}): Promise<PosStateDataDTO> {
  return requestJson<PosStateDataDTO>("/api/session", {
    method: "POST",
    body: JSON.stringify({
      action: "confirm_wallet_activate",
      walletAddress: params.walletAddress,
      signedL1TxBase64: params.signedL1TxBase64,
      ...(params.signedErApproveTxBase64
        ? { signedErApproveTxBase64: params.signedErApproveTxBase64 }
        : {}),
    } satisfies SessionRequest),
  });
}

/** 3.4 POST /api/topup */
export function postTopUp(
  payload: TopUpRequest = {},
): Promise<TopUpDataDTO> {
  return requestJson<TopUpDataDTO>("/api/topup", {
    method: "POST",
    body: JSON.stringify({
      walletAddress: payload.walletAddress ?? null,
    } satisfies TopUpRequest),
  });
}

/** 3.5 POST /api/checkout (v1 itemSlug + v2 orderId / customAmountMicroUsdc) */
export function postCheckout(
  payload: CheckoutRequest,
): Promise<CheckoutDataDTO> {
  return requestJson<CheckoutDataDTO>("/api/checkout", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/** 3.6 GET /api/receipt/:id */
export function fetchReceipt(
  id: string,
  signal?: AbortSignal,
): Promise<ReceiptLookupDataDTO> {
  return requestJson<ReceiptLookupDataDTO>(
    `/api/receipt/${encodeURIComponent(id)}`,
    {
      method: "GET",
      signal,
    },
  );
}

// ---------------------------------------------------------------------------
// Frozen v2 REST Endpoints (docs/contracts/API_CONTRACT_V2.md §3)
// ---------------------------------------------------------------------------

/** v2 3.1 GET /api/merchant */
export function getMerchantDashboard(
  signal?: AbortSignal,
): Promise<MerchantDashboardResponse> {
  return requestJson<MerchantDashboardResponse>("/api/merchant", {
    method: "GET",
    signal,
  });
}

/** v2 3.2 POST /api/merchant/config */
export function updateMerchantConfig(
  body: UpdateMerchantConfigRequest,
): Promise<UpdateMerchantConfigResponse> {
  return requestJson<UpdateMerchantConfigResponse>("/api/merchant/config", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/** v2 3.3 POST /api/merchant/pool */
export function fundMerchantPool(
  body: FundPoolRequest,
): Promise<FundPoolResponse> {
  return requestJson<FundPoolResponse>("/api/merchant/pool", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/** v2 3.4 POST /api/merchant/withdraw */
export function withdrawMerchantRevenue(
  body: MerchantWithdrawRequest,
): Promise<WithdrawResponse> {
  return requestJson<WithdrawResponse>("/api/merchant/withdraw", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/** v2 3.5 POST /api/orders */
export function createMerchantOrder(
  body: CreateOrderRequest,
): Promise<CreateOrderResponse> {
  return requestJson<CreateOrderResponse>("/api/orders", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/** v2 3.6 GET /api/orders/[id] */
export function getMerchantOrder(
  orderId: string,
  signal?: AbortSignal,
): Promise<GetOrderResponse> {
  return requestJson<GetOrderResponse>(
    `/api/orders/${encodeURIComponent(orderId)}`,
    {
      method: "GET",
      signal,
    },
  );
}

/** v2 3.7 POST /api/withdraw */
export function withdrawCustomerAsset(
  body: CustomerWithdrawRequest,
): Promise<WithdrawResponse> {
  return requestJson<WithdrawResponse>("/api/withdraw", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

// ---------------------------------------------------------------------------
// TapMaybe v5 Reusable Payment Links REST Endpoints
// ---------------------------------------------------------------------------

/** GET /api/payment-links */
export function listPaymentLinksApi(
  signal?: AbortSignal,
): Promise<ListPaymentLinksResponse> {
  return requestJson<ListPaymentLinksResponse>("/api/payment-links", {
    method: "GET",
    signal,
  });
}

/** POST /api/payment-links */
export function createPaymentLinkApi(
  body: CreatePaymentLinkRequest,
): Promise<CreatePaymentLinkResponse> {
  return requestJson<CreatePaymentLinkResponse>("/api/payment-links", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/** GET /api/payment-links/[id] */
export function getPaymentLinkApi(
  idOrCode: string,
  signal?: AbortSignal,
): Promise<GetPaymentLinkResponse> {
  return requestJson<GetPaymentLinkResponse>(
    `/api/payment-links/${encodeURIComponent(idOrCode)}`,
    {
      method: "GET",
      signal,
    },
  );
}

/** PATCH /api/payment-links/[id] */
export function updatePaymentLinkApi(
  idOrCode: string,
  body: UpdatePaymentLinkRequest,
): Promise<UpdatePaymentLinkResponse> {
  return requestJson<UpdatePaymentLinkResponse>(
    `/api/payment-links/${encodeURIComponent(idOrCode)}`,
    {
      method: "PATCH",
      body: JSON.stringify(body),
    },
  );
}

/** DELETE /api/payment-links/[id] */
export function deletePaymentLinkApi(
  idOrCode: string,
): Promise<{ deletedId: string }> {
  return requestJson<{ deletedId: string }>(
    `/api/payment-links/${encodeURIComponent(idOrCode)}`,
    {
      method: "DELETE",
    },
  );
}

// ---------------------------------------------------------------------------
// Browser-Safe Utilities (Idempotency, Address Validation & Base64 TX Serialization)
// ---------------------------------------------------------------------------

export function isValidSolanaAddress(value: string): boolean {
  return solanaAddressSchema.safeParse(value.trim()).success;
}

export function createIdempotencyKey(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  const rand = Math.random().toString(36).slice(2, 12);
  return `tap_${Date.now()}_${rand}`;
}

export function decodeBase64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeBytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}
