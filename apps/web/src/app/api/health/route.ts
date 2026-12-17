import { handleRouteError, jsonOk } from "@/server/http";
import { probeSystemHealth } from "@/server/solana-rail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const health = await probeSystemHealth();
    return jsonOk(health);
  } catch (error) {
    return handleRouteError(error);
  }
}
