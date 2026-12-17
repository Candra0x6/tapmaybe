import type { Metadata } from "next";
import { MobileOrderCheckout } from "@/components/pos/MobileOrderCheckout";
import { getMerchantShopProfile } from "@/server/merchant-store";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const shop = getMerchantShopProfile();
  return {
    title: `Pay Bill — ${shop.shopName}`,
    description:
      "Pay your merchant counter bill privately on Solana Devnet with MagicBlock Intel TDX PER and instant Free Ephemeral VRF rewards.",
  };
}

interface PayOrderPageProps {
  params: Promise<{
    orderId: string;
  }>;
}

export default async function PayOrderPage({ params }: PayOrderPageProps) {
  const { orderId } = await params;
  const shop = getMerchantShopProfile();
  return (
    <MobileOrderCheckout
      orderId={decodeURIComponent(orderId)}
      initialShopName={shop.shopName}
      initialTagline={shop.tagline}
      initialBranding={shop.branding}
    />
  );
}
