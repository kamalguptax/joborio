"use client";

import { Suspense, useEffect, useState } from "react";
import { fetchEmployerBilling } from "@/lib/api/employer";
import BrandCampaignWizard from "@/components/employer/BrandCampaignWizard";
import { PageSkeleton } from "@/components/ui/Skeleton";

function NewCampaignPageInner() {
  const [canGoLive, setCanGoLive] = useState(false);
  const [billingMissing, setBillingMissing] = useState<string[]>([]);
  const [walletUsd, setWalletUsd] = useState(0);

  useEffect(() => {
    fetchEmployerBilling()
      .then((d) => {
        setCanGoLive(Boolean(d.can_go_live));
        setBillingMissing(d.missing_labels ?? []);
        setWalletUsd(Number(d.prepaid_balance_usd ?? 0));
      })
      .catch(() => {
        setCanGoLive(false);
        setBillingMissing([]);
        setWalletUsd(0);
      });
  }, []);

  return (
    <BrandCampaignWizard
      canGoLive={canGoLive}
      billingMissing={billingMissing}
      walletUsd={walletUsd}
    />
  );
}

export default function NewEmployerProgramPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewCampaignPageInner />
    </Suspense>
  );
}
