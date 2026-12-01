import LegalGroupPage from "@/components/legal/LegalGroupPage";
import { getLegalGroup } from "@/lib/legal/groups";
import { groupMetadata } from "@/lib/legal/meta";

const group = getLegalGroup("/terms");

export const metadata = groupMetadata(group);

export default function TermsPage() {
  return <LegalGroupPage group={group} />;
}
