import type { Metadata } from "next";
import { PaymentLinkCheckout } from "@/components/customer/PaymentLinkCheckout";
import {
  getMerchantShopProfile,
  getPaymentLinkByCode,
} from "@/server/merchant-store";

export const dynamic = "force-dynamic";

interface PaymentLinkPageProps {
  params: Promise<{ code: string }>;
}

export async function generateMetadata({
  params,
}: PaymentLinkPageProps): Promise<Metadata> {
  const { code } = await params;
  const decoded = decodeURIComponent(code);
  const shop = getMerchantShopProfile();
  const link = getPaymentLinkByCode(decoded);

  return {
    title: link
      ? `${link.title} — ${shop.shopName}`
      : `${shop.shopName} — TapMaybe Payment Link`,
    description:
      link?.description ??
      shop.branding.welcomeNote ??
      "Instant private USDC checkout on Solana with verifiable MagicBlock VRF free rebates and NVIDIA / Cloudflare stock bonuses.",
  };
}

export default async function HostedPaymentLinkPage({
  params,
}: PaymentLinkPageProps) {
  const { code } = await params;
  const decoded = decodeURIComponent(code);
  const shop = getMerchantShopProfile();
  const initialLink = getPaymentLinkByCode(decoded);

  return (
    <PaymentLinkCheckout
      code={decoded}
      initialLink={initialLink}
      initialShopName={shop.shopName}
      initialTagline={shop.tagline}
      initialBranding={shop.branding}
      initialMenu={shop.menu}
    />
  );
}
