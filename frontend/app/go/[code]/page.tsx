import GoRedirect from "@/components/go/GoRedirect";
import { STATIC_EXPORT_PLACEHOLDER } from "@/lib/staticExport";

export function generateStaticParams() {
  return [{ code: STATIC_EXPORT_PLACEHOLDER }];
}

export default function GoCodePage() {
  return <GoRedirect />;
}
