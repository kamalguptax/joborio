// Generated from the Upclift terms & policy document. Text is verbatim; edit the .docx and re-generate.
export type Item = { label?: string; text: string; href?: string };

export type Block =
  | { t: "p"; text: string }
  | { t: "lead"; text: string }
  | { t: "ul"; items: Item[] }
  | { t: "kv"; rows: [string, string][] };

export type Section = { id: string; num: string | null; title: string | null; blocks: Block[] };

export type LegalDoc = {
  slug: string;
  title: string;
  /** Key/value lines at the top of the document (effective date, operator, website...). */
  meta: [string, string][];
  /** Opening paragraph(s) shown in the page banner. */
  intro: Block[];
  sections: Section[];
};

export type AboutStep = { num: number; title: string; blocks: Block[] };
export type AboutSection = { title: string; blocks: Block[]; steps: AboutStep[] };
export type CompanySection = { title: string; blocks: Block[] };
