import { sessionRequestSchema } from "@tapmaybe/shared";
import { handleRouteError, jsonOk, parseJsonBody } from "@/server/http";
import {
  bindWalletSession,
  initDemoSession,
  resetDemoSession,
  switchToDemoSession,
} from "@/server/session";
import {
  confirmWalletActivate,
  getPosState,
  prepareWalletActivate,
  resetDemoCardBalance,
} from "@/server/solana-rail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let setCookieHeader: string | undefined;
  try {
    const rawBody = await parseJsonBody(request, false);
    const body = sessionRequestSchema.parse(rawBody);

    switch (body.action) {
      case "init_demo": {
        const resolved = initDemoSession(request);
        setCookieHeader = resolved.setCookieHeader;
        const state = await getPosState(resolved.session);
        return jsonOk(state, { setCookieHeader });
      }

      case "reset_demo": {
        const resolved = resetDemoSession(request);
        setCookieHeader = resolved.setCookieHeader;
        await resetDemoCardBalance(resolved.session);
        const state = await getPosState(resolved.session);
        return jsonOk(state, { setCookieHeader });
      }

      case "switch_to_demo": {
        const resolved = switchToDemoSession(request);
        setCookieHeader = resolved.setCookieHeader;
        const state = await getPosState(resolved.session);
        return jsonOk(state, { setCookieHeader });
      }

      case "connect_wallet": {
        const resolved = bindWalletSession(request, body.walletAddress);
        setCookieHeader = resolved.setCookieHeader;
        const state = await getPosState(resolved.session, body.walletAddress);
        return jsonOk(state, { setCookieHeader });
      }

      case "prepare_wallet_activate": {
        const resolved = bindWalletSession(request, body.walletAddress);
        setCookieHeader = resolved.setCookieHeader;
        const prepared = await prepareWalletActivate(body.walletAddress);
        return jsonOk(prepared, { setCookieHeader });
      }

      case "confirm_wallet_activate": {
        const resolved = bindWalletSession(request, body.walletAddress);
        setCookieHeader = resolved.setCookieHeader;
        const state = await confirmWalletActivate({
          session: resolved.session,
          walletAddress: body.walletAddress,
          signedL1TxBase64: body.signedL1TxBase64,
          signedErApproveTxBase64: body.signedErApproveTxBase64,
        });
        return jsonOk(state, { setCookieHeader });
      }
    }
  } catch (error) {
    return handleRouteError(error, setCookieHeader);
  }
}
