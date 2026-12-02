import type { Metadata } from "next";
import { getLegalDoc } from "./documents";
import type { LegalGroup } from "./groups";

/** Opening paragraph of the page's first document, trimmed for the meta description. */
export function groupMetadata(group: LegalGroup): Metadata {
  const doc = getLegalDoc(group.slugs[0]);
  const first =
    doc.intro.find((b) => b.t === "p") ?? doc.sections.flatMap((s) => s.blocks).find((b) => b.t === "p");
  const text = first && first.t === "p" ? first.text : group.title;
  const description = text.length <= 160 ? text : `${text.slice(0, 157).replace(/\s+\S*$/, "")}…`;
  return { title: group.title, description, alternates: { canonical: group.path } };
}
