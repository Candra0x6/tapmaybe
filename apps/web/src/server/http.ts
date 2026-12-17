import { NextResponse } from "next/server";
import { ZodError } from "zod";
import type { ApiErrorBody, ApiErrorCode, ApiSuccessBody } from "@tapmaybe/shared";

const DEFAULT_HEADERS: Readonly<Record<string, string>> = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store, max-age=0",
};

/**
 * Redacts TEE auth tokens or secret query parameters before logging or returning messages.
 */
export function redactSecrets(input: string): string {
  return input
    .replace(/([?&]token=)[^&\s"'`]+/gi, "$1[REDACTED]")
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi, "$1[REDACTED]");
}

export class TapMaybeApiError extends Error {
  public readonly code: ApiErrorCode;
  public readonly status: number;
  public readonly retryable: boolean;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: ApiErrorCode,
    message: string,
    status: number,
    retryable: boolean,
    details?: Record<string, unknown>,
  ) {
    super(redactSecrets(message));
    this.name = "TapMaybeApiError";
    this.code = code;
    this.status = status;
    this.retryable = retryable;
    this.details = details;
  }
}

export function jsonOk<T>(
  data: T,
  options?: { status?: number; setCookieHeader?: string },
): NextResponse<ApiSuccessBody<T>> {
  const headers = new Headers(DEFAULT_HEADERS);
  if (options?.setCookieHeader) {
    headers.set("Set-Cookie", options.setCookieHeader);
  }
  return NextResponse.json<ApiSuccessBody<T>>(
    { ok: true, data },
    { status: options?.status ?? 200, headers },
  );
}

export function jsonError(
  code: ApiErrorCode,
  message: string,
  status: number,
  retryable: boolean,
  details?: Record<string, unknown>,
  setCookieHeader?: string,
): NextResponse<ApiErrorBody> {
  const headers = new Headers(DEFAULT_HEADERS);
  if (setCookieHeader) {
    headers.set("Set-Cookie", setCookieHeader);
  }
  const body: ApiErrorBody = {
    ok: false,
    error: {
      code,
      message: redactSecrets(message),
      retryable,
      ...(details ? { details } : {}),
    },
  };
  return NextResponse.json<ApiErrorBody>(body, { status, headers });
}

export function handleRouteError(
  error: unknown,
  setCookieHeader?: string,
): NextResponse<ApiErrorBody> {
  if (error instanceof TapMaybeApiError) {
    return jsonError(
      error.code,
      error.message,
      error.status,
      error.retryable,
      error.details,
      setCookieHeader,
    );
  }

  if (error instanceof ZodError) {
    const firstIssue = error.issues[0];
    const message = firstIssue
      ? `${firstIssue.path.join(".") || "request"}: ${firstIssue.message}`
      : "Invalid request payload";
    return jsonError(
      "INVALID_REQUEST",
      message,
      400,
      false,
      {
        issues: error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
      setCookieHeader,
    );
  }

  const rawMessage =
    error instanceof Error ? error.message : "Unexpected server error";
  const safeMessage = redactSecrets(rawMessage);

  // Detect transport / RPC availability failures cleanly
  if (
    /ECONNREFUSED|ENOTFOUND|ETIMEDOUT|fetch failed|429 Too Many Requests|502 Bad Gateway|503 Service Unavailable|RPC unavailable/i.test(
      safeMessage,
    )
  ) {
    return jsonError(
      "RPC_UNAVAILABLE",
      "Solana Devnet or MagicBlock RPC is temporarily unavailable. Please retry.",
      503,
      true,
      undefined,
      setCookieHeader,
    );
  }

  return jsonError(
    "INTERNAL_ERROR",
    safeMessage || "Unexpected internal server error",
    500,
    true,
    undefined,
    setCookieHeader,
  );
}

/**
 * Safely parses a JSON request body. If `allowEmpty` is true and the body is blank, returns `{}`.
 */
export async function parseJsonBody(
  request: Request,
  allowEmpty = false,
): Promise<unknown> {
  const raw = await request.text();
  if (raw.trim().length === 0) {
    if (allowEmpty) {
      return {};
    }
    throw new TapMaybeApiError(
      "INVALID_REQUEST",
      "Request body must be valid JSON",
      400,
      false,
    );
  }
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new TapMaybeApiError(
      "INVALID_REQUEST",
      "Malformed JSON request body",
      400,
      false,
    );
  }
}
