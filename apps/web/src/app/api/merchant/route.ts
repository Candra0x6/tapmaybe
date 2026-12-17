import { handleRouteError, jsonOk } from "@/server/http";
import { getMerchantDashboard } from "@/server/solana-rail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const dashboard = await getMerchantDashboard();
    return jsonOk(dashboard);
  } catch (error) {
    return handleRouteError(error);
  }
}
