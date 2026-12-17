import { receiptIdParamSchema, type ReceiptLookupDataDTO } from "@tapmaybe/shared";
import {
  TapMaybeApiError,
  handleRouteError,
  jsonOk,
} from "@/server/http";
import { getReceiptById } from "@/server/receipt-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface ReceiptRouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: ReceiptRouteContext) {
  try {
    const { id } = await context.params;
    const receiptId = receiptIdParamSchema.parse(id);

    const receipt = getReceiptById(receiptId);
    if (!receipt) {
      throw new TapMaybeApiError(
        "RECEIPT_NOT_FOUND",
        `Receipt "${receiptId}" was not found.`,
        404,
        false,
      );
    }

    const payload: ReceiptLookupDataDTO = { receipt };
    return jsonOk(payload);
  } catch (error) {
    return handleRouteError(error);
  }
}
