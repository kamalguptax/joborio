import type { Metadata } from "next";
import PageTemplate from "@/components/layout/PageTemplate";
import { pages } from "@/lib/pages";
import HowItWorks from "@/components/Howitworks";
import CreatorsWhyChoose from "@/components/creators/CreatorsWhyChoose";
import ApprovedCreatorsDirectory from "@/components/creators/ApprovedCreatorsDirectory";

export const metadata: Metadata = { title: "Creators", description: pages.creators.description };

export default function Page() {
  return (
    <PageTemplate
      c={pages.creators}
      featuresSlot={
        <>
          {/* Same "How it works" section as the home page (replaces the older timeline). */}
          <HowItWorks />
          <CreatorsWhyChoose />
          <ApprovedCreatorsDirectory />
        </>
      }
    />
  );
}