import LegalGroupPage from "@/components/legal/LegalGroupPage";
import { getLegalGroup } from "@/lib/legal/groups";
import { groupMetadata } from "@/lib/legal/meta";

const group = getLegalGroup("/policies");

export const metadata = groupMetadata(group);

export default function PoliciesPage() {
  return <LegalGroupPage group={group} />;
}
