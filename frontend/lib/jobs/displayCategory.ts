/** Feed jobs with no category arrive as "Uncategorized". Guess a label from the title. */
const FROM_TITLE: Array<[RegExp, string]> = [
  [
    /\b(food|beverage|hospitality|housekeep|concierge|hotel|chef|kitchen|waiter|waitress|barista|restaurant|catering|gym|fitness|reservation)\b/i,
    "Hospitality",
  ],
  [/\b(account|finance|auditor|bookkeep)\b/i, "Accounting / Finance"],
  [
    /\b(software|developer|programmer|devops|cyber|frontend|backend|full[\s-]?stack)\b/i,
    "IT / Computing / Software",
  ],
  [/\b(sales|business development)\b/i, "Sales"],
  [/\b(market|brand|seo|social media)\b/i, "Marketing / advertising / PR"],
  [/\b(nurse|doctor|clinic|pharma|health|medical)\b/i, "Healthcare"],
  [/\b(teacher|tutor|faculty|professor)\b/i, "Education"],
  [/\b(recruit|human resource|\bhr\b)\b/i, "HR & recruitment"],
  [/\b(customer service|call center|helpdesk|support agent)\b/i, "Customer service / support"],
  [/\b(construct|electrician|plumber|welder|carpenter|mason)\b/i, "Construction / trades"],
  [/\b(designer|graphic|illustrat|animator)\b/i, "Creative / design / arts & media"],
  [/\b(real estate|property)\b/i, "Property"],
  [/\b(scientist|laboratory|\bqa\b|quality assurance)\b/i, "Scientific / QA"],
  [/\bengineer/i, "Engineering"],
];

export function displayJobCategory(
  category: string | null | undefined,
  ...hints: Array<string | null | undefined>
): string {
  const raw = String(category ?? "").trim();
  if (raw && !/^uncategorized$/i.test(raw)) return raw;
  const hay = hints.filter(Boolean).join(" ");
  for (const [pattern, label] of FROM_TITLE) {
    if (pattern.test(hay)) return label;
  }
  return "";
}
