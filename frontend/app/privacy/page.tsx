import LegalGroupPage from "@/components/legal/LegalGroupPage";
import { getLegalGroup } from "@/lib/legal/groups";
import { groupMetadata } from "@/lib/legal/meta";

const group = getLegalGroup("/privacy");

export const metadata = groupMetadata(group);

export default function PrivacyPage() {
  return <LegalGroupPage group={group} />;
}
