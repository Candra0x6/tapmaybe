import type { Metadata } from "next";
import { StorefrontCheckoutApp } from "@/components/customer/StorefrontCheckoutApp";
import { getMerchantShopProfile } from "@/server/merchant-store";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const shop = getMerchantShopProfile();
  return {
    title: `${shop.shopName} — TapMaybe Checkout`,
    description:
      shop.branding.welcomeNote ||
      "Instant private USDC checkout on Solana with verifiable MagicBlock VRF free rebates and NVIDIA / Cloudflare stock bonuses.",
  };
}

interface StorefrontPageProps {
  params: Promise<{ slug: string }>;
}

export default async function StorefrontPayPage({
  params,
}: StorefrontPageProps) {
  const { slug } = await params;
  const shop = getMerchantShopProfile();
  return (
    <StorefrontCheckoutApp
      slug={slug}
      initialShopName={shop.shopName}
      initialTagline={shop.tagline}
      initialBranding={shop.branding}
    />
  );
}
