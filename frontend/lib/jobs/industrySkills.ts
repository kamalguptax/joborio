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

const SOFTWARE_SKILLS = [
  "JavaScript", "TypeScript", "Python", "Java", "C#", "PHP", "React", "Angular", "Node.js",
  "SQL", "REST APIs", "Git", "Cloud (AWS / Azure)", "DevOps", "QA Testing", "Mobile Development",
];
const SECURITY_SKILLS = [
  "Network Security", "Penetration Testing", "SIEM", "SOC Operations", "Incident Response",
  "Vulnerability Assessment", "IAM", "Firewalls", "Compliance (ISO 27001)", "Cloud Security",
];
const SUPPORT_SKILLS = [
  "Customer Service", "Ticketing (Zendesk / Freshdesk)", "Troubleshooting", "Live Chat",
  "Call Handling", "Escalation Management", "CRM", "Communication",
];
const DATA_SKILLS = [
  "SQL", "Excel", "Power BI", "Tableau", "Python", "Data Analysis", "Data Visualization",
  "Statistics", "Machine Learning", "Data Engineering",
];
const CONTENT_SKILLS = [
  "Content Writing", "Copywriting", "Video Editing", "Photography", "Social Media",
  "Journalism", "Podcasting", "Storytelling", "SEO Writing",
];
const OPERATIONS_SKILLS = [
  "Operations Management", "Process Improvement", "Vendor Management", "Supply Chain",
  "Inventory Management", "Reporting", "Excel", "Project Management",
];
const HR_SKILLS = SKILLS_BY_INDUSTRY.hr;
const FINANCE_ACCOUNTING_SKILLS = [
  ...SKILLS_BY_INDUSTRY.finance,
  "Bookkeeping", "Tally", "GST", "Financial Reporting",
];
const SALES_MARKETING_SKILLS = [
  ...SKILLS_BY_INDUSTRY.sales.slice(0, 6),
  ...SKILLS_BY_INDUSTRY.marketing.slice(0, 7),
];

/** Creator niche names (admin campaign categories) → skills. */
Object.assign(SKILLS_BY_INDUSTRY, {
  "it/computers - software": SOFTWARE_SKILLS,
  "information technology": SKILLS_BY_INDUSTRY.it,
  software: SOFTWARE_SKILLS,
  "software engineering": [...SOFTWARE_SKILLS, "System Design", "Microservices"],
  "it management": [
    "IT Strategy", "Project Management", "ITIL", "Vendor Management", "Budgeting",
    "Team Leadership", "Infrastructure Management", "Service Delivery",
  ],
  security: SECURITY_SKILLS,
  cybersecurity: SECURITY_SKILLS,
  "technical support": [
    "Troubleshooting", "Help Desk", "Windows / macOS", "Active Directory", "Networking Basics",
    "Hardware Support", "Ticketing", "Remote Support",
  ],
  "it/computers - hardware & networking": [
    "Networking (CCNA)", "Routers & Switches", "LAN / WAN", "Hardware Repair", "Server Administration",
    "Firewalls", "Wireless Networks", "Network Monitoring",
  ],
  "industrial engineering": [
    "Process Optimization", "Lean Manufacturing", "Six Sigma", "Time & Motion Study",
    "Production Planning", "AutoCAD", "Quality Control", "Ergonomics",
  ],
  "automotive/automobile/ancillaries": [
    "Automotive Design", "Vehicle Testing", "CAD / CATIA", "Quality Control", "Production",
    "Service Advisor", "Auto Sales", "EV Technology",
  ],
  "oil/gas/petroleum": [
    "Drilling", "Process Engineering", "HSE", "Pipeline Engineering", "Refinery Operations",
    "Reservoir Engineering", "Instrumentation", "Maintenance",
  ],
  construction: [
    "Site Supervision", "Civil Engineering", "AutoCAD", "Quantity Surveying", "Estimation",
    "Project Management", "Safety (HSE)", "Structural Design",
  ],
  "financial services": SKILLS_BY_INDUSTRY.finance,
  banking: [
    "Banking Operations", "Credit Analysis", "Relationship Management", "Loans", "KYC / AML",
    "Retail Banking", "Branch Operations", "Compliance",
  ],
  insurance: [
    "Underwriting", "Claims Processing", "Insurance Sales", "Policy Servicing", "Risk Assessment",
    "Actuarial", "IRDAI Compliance",
  ],
  "consulting/advisory services": SKILLS_BY_INDUSTRY.consulting,
  pharmaceutical: [
    "Medical Representative", "Regulatory Affairs", "Quality Assurance", "Clinical Research",
    "GMP", "Pharmacovigilance", "Formulation", "Production",
  ],
  "bio technology & life sciences": [
    "Molecular Biology", "Lab Techniques", "Clinical Research", "Bioinformatics", "PCR",
    "Cell Culture", "Research & Development", "Quality Control",
  ],
  "internet/e-commerce": SKILLS_BY_INDUSTRY["e-commerce"],
  "advertising/pr/events": [
    "Public Relations", "Event Management", "Media Planning", "Copywriting", "Brand Strategy",
    "Influencer Marketing", "Client Servicing", "Campaign Management",
  ],
  services: [
    "Customer Service", "Client Servicing", "Communication", "Operations", "Sales",
    "Problem Solving", "MS Office",
  ],
  "operations & logistics": [...SKILLS_BY_INDUSTRY.logistics, "Operations Management"],
  "logistics & supply chain": SKILLS_BY_INDUSTRY.logistics,
  retailing: SKILLS_BY_INDUSTRY.retail,
  "airlines/aviation/aerospace": [
    "Cabin Crew", "Ground Operations", "Aircraft Maintenance", "Aviation Safety",
    "Ticketing / Reservations", "Aerospace Engineering", "Air Traffic Operations",
  ],
  "telecom/isp": SKILLS_BY_INDUSTRY.telecom,
  bpo: [
    "Voice Process", "Non-voice Process", "Customer Service", "Chat Support", "Email Support",
    "Data Entry", "Communication", "Typing Speed",
  ],
  "content & media": CONTENT_SKILLS,
  "creative & design": [...SKILLS_BY_INDUSTRY.design, "Video Editing"],
  "customer support": SUPPORT_SKILLS,
  "data & analytics": DATA_SKILLS,
  "education & upskilling": [...SKILLS_BY_INDUSTRY.education, "Online Teaching", "Training"],
  teaching: SKILLS_BY_INDUSTRY.education,
  energy: [
    "Solar / Renewable Energy", "Power Plant Operations", "Electrical Engineering", "Energy Audit",
    "Grid Operations", "HSE", "Maintenance",
  ],
  "finance & accounting": FINANCE_ACCOUNTING_SKILLS,
  "government & public sector": [
    "Public Administration", "Policy Analysis", "Report Writing", "Compliance",
    "Exam Preparation", "Project Management", "Communication",
  ],
  "human resources": HR_SKILLS,
  legal: [
    "Legal Research", "Contract Drafting", "Litigation", "Corporate Law", "Compliance",
    "Intellectual Property", "Legal Writing",
  ],
  operations: OPERATIONS_SKILLS,
  "product management": [
    "Product Strategy", "Roadmapping", "User Research", "Agile / Scrum", "Analytics",
    "PRD Writing", "Stakeholder Management", "A/B Testing",
  ],
  "sales & marketing": SALES_MARKETING_SKILLS,
  "skilled trades": [
    "Electrician", "Plumbing", "Welding", "Carpentry", "HVAC", "Machine Operation",
    "Painting", "Driving",
  ],
});

/** Shown for a custom / unmapped industry so the Skills box is never empty. */
const GENERAL_SKILLS = [
  "Communication", "MS Office", "Excel", "Project Management", "Customer Service",
  "Sales", "Social Media", "Content Writing", "Data Analysis", "Leadership",
];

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
  if (hasUnknownIndustry) {
    for (const skill of GENERAL_SKILLS) {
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
