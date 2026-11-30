/** Contact form options and validation. The API stays the source of truth. */

export const CONTACT_ROLES = ["Creator", "Publisher", "Brand", "Other"] as const;

export const CONTACT_SUBJECTS = [
  "General Inquiry",
  "Support",
  "Partnership",
  "Billing",
  "Report Issue",
  "Other",
] as const;

export const MESSAGE_MIN = 20;
export const MESSAGE_MAX = 3000;

export const ATTACHMENT_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
export const ATTACHMENT_EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp", ".pdf", ".doc", ".docx", ".txt"];
/** Value for the file input's `accept` attribute. */
export const ATTACHMENT_ACCEPT = ATTACHMENT_EXTENSIONS.join(",");

/** Optional, but if filled it needs a country code, e.g. +91 98765 43210. */
export function phoneProblem(value: string): string | null {
  const v = value.trim();
  if (!v) return null;
  if (!v.startsWith("+")) return "Start with the country code, for example +91 98765 43210.";
  if (!/^\+[\d\s\-().]+$/.test(v)) return "Use digits, spaces and dashes only.";
  const digits = v.replace(/\D/g, "").length;
  if (digits < 8 || digits > 15) return "Enter a valid phone number with country code.";
  return null;
}

export function messageProblem(value: string): string | null {
  const length = value.trim().length;
  if (length === 0) return "Message is required.";
  if (length < MESSAGE_MIN) {
    return `Write at least ${MESSAGE_MIN} characters (${MESSAGE_MIN - length} more to go).`;
  }
  return null;
}

export function attachmentProblem(file: File): string | null {
  const name = file.name.toLowerCase();
  if (!ATTACHMENT_EXTENSIONS.some((ext) => name.endsWith(ext))) {
    return "Attach a screenshot (PNG, JPG, WebP) or a document (PDF, DOC, DOCX, TXT).";
  }
  if (file.size > ATTACHMENT_MAX_BYTES) {
    return "File is larger than 5 MB. Compress it or attach a smaller one.";
  }
  return null;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
