/**
 * Skill suggestions per industry. Keys are lowercase industry labels.
 * The Preferences form shows only the skills of the industries a creator picked.
 */
const SKILLS_BY_INDUSTRY: Record<string, string[]> = {
  it: [
    "JavaScript", "TypeScript", "Python", "Java", "React", "Node.js", "SQL",
    "Cloud (AWS / Azure)", "DevOps", "Cybersecurity", "QA Testing", "System Administration",
  ],
  technology: [
    "JavaScript", "TypeScript", "React", "Node.js", "Python", "Java", "Cloud (AWS / Azure)",
    "Machine Learning", "Data Analysis", "UI/UX Design", "Product Management", "Cybersecurity",
  ],
  engineering: [
    "Software Development", "Mechanical Design", "Civil Engineering", "Electrical Systems",
    "AutoCAD", "SolidWorks", "Embedded Systems", "Project Management", "Quality Assurance",
  ],
  marketing: [
    "SEO", "SEM", "Content Marketing", "Social Media Marketing", "Email Marketing",
    "Google Ads", "Meta Ads", "Performance Marketing", "Brand Strategy", "Copywriting", "Analytics",
  ],
  sales: [
    "B2B Sales", "Inside Sales", "Lead Generation", "Negotiation", "CRM (Salesforce / HubSpot)",
    "Account Management", "Cold Calling", "Business Development", "Sales Forecasting",
  ],
  finance: [
    "Financial Analysis", "Financial Modelling", "Budgeting & Forecasting", "Accounting",
    "Auditing", "Taxation", "Risk Management", "Excel", "Treasury",
  ],
  accounting: [
    "Bookkeeping", "Tally", "GST", "Taxation", "Auditing", "Accounts Payable",
    "Accounts Receivable", "Excel", "Financial Reporting",
  ],
  healthcare: [
    "Patient Care", "Nursing", "Clinical Research", "Pharmacy", "Medical Coding",
    "Healthcare Administration", "Lab Techniques", "Electronic Health Records",
  ],
  education: [
    "Teaching", "Curriculum Design", "Instructional Design", "Classroom Management",
    "E-learning Tools", "Student Counselling", "Content Creation", "Assessment Design",
  ],
  edtech: [
    "Instructional Design", "Curriculum Design", "LMS", "Video Lessons", "Content Writing",
    "Student Success", "Teaching",
  ],
  "e-commerce": [
    "Marketplace Management", "Shopify", "Amazon Seller Central", "Catalog Management",
    "Merchandising", "Supply Chain", "Customer Support", "Growth Marketing",
  ],
  retail: [
    "Store Operations", "Visual Merchandising", "Inventory Management", "Retail Sales",
    "Customer Service", "POS Systems",
  ],
  manufacturing: [
    "Production Planning", "Quality Control", "Lean Manufacturing", "Six Sigma",
    "CNC Operation", "Supply Chain", "Maintenance", "Industrial Safety",
  ],
  media: [
    "Content Writing", "Video Editing", "Photography", "Graphic Design", "Journalism",
    "Copywriting", "Social Media", "Podcasting",
  ],
  telecom: [
    "Network Engineering", "RF Planning", "Fiber Optics", "5G", "NOC Operations", "Telecom Sales",
  ],
  consulting: [
    "Management Consulting", "Strategy", "Business Analysis", "Change Management",
    "Presentation Skills", "Market Research", "Excel",
  ],
  logistics: [
    "Supply Chain", "Warehouse Management", "Fleet Management", "Procurement",
    "Inventory Control", "Last-mile Delivery",
  ],
  "real estate": [
    "Property Sales", "Leasing", "Property Management", "Negotiation", "Market Analysis",
    "Facility Management",
  ],
  travel: [
    "Travel Planning", "Tour Operations", "Reservations (GDS)", "Customer Service", "Destination Knowledge",
  ],
  hospitality: [
    "Hotel Operations", "Front Desk", "Food & Beverage", "Housekeeping Management",
    "Guest Relations", "Event Management",
  ],
  fintech: [
    "Payments", "KYC / AML", "Risk Analysis", "Lending", "Compliance", "Data Analysis", "Product Management",
  ],
  bfsi: [
    "Banking Operations", "Insurance", "Underwriting", "Credit Analysis", "Relationship Management", "Compliance",
  ],
  saas: [
    "Customer Success", "Product Management", "Solutions Engineering", "Account Executive",
    "Onboarding", "SDR / BDR",
  ],
  hr: [
    "Talent Acquisition", "Recruitment", "Payroll", "Employee Engagement", "HRBP",
    "Learning & Development", "People Operations",
  ],
  design: [
    "UI/UX Design", "Figma", "Graphic Design", "Brand Design", "Motion Design",
    "Illustration", "Adobe Photoshop", "Adobe Illustrator",
  ],
};

const key = (value: string) => value.trim().toLowerCase();

export type IndustrySkills = {
  /** Suggested skills for the selected industries (newest industry first). */
  options: string[];
  /** True when a selected industry has no built-in list (custom / feed category). */
  hasUnknownIndustry: boolean;
};

export function skillsForIndustries(industries: string[]): IndustrySkills {
  const seen = new Set<string>();
  const options: string[] = [];
  let hasUnknownIndustry = false;
  // Newest industry first, so the one just picked is on top of the dropdown.
  for (let i = industries.length - 1; i >= 0; i -= 1) {
    const list = SKILLS_BY_INDUSTRY[key(industries[i])];
    if (!list) {
      hasUnknownIndustry = true;
      continue;
    }
    for (const skill of list) {
      const k = key(skill);
      if (seen.has(k)) continue;
      seen.add(k);
      options.push(skill);
    }
  }
  return { options, hasUnknownIndustry };
}

/** Drop skills that no longer belong to any selected industry. */
export function pruneSkills(skills: string[], industries: string[]): string[] {
  if (industries.length === 0) return [];
  const { options, hasUnknownIndustry } = skillsForIndustries(industries);
  // Custom industries allow typed skills, so keep everything in that case.
  if (hasUnknownIndustry) return skills;
  const allowed = new Set(options.map(key));
  return skills.filter((s) => allowed.has(key(s)));
}
