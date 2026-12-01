import { CONTACT_EMAIL, SITE_NAME, absoluteUrl } from "@/lib/site";

// Required so the file is generated at build time with `output: "export"` (Hostinger).
export const dynamic = "force-static";

/**
 * llms.txt — a plain Markdown guide to the site for AI assistants and crawlers
 * (format: https://llmstxt.org). Every statement below is taken from the Upclift terms &
 * policy document; keep it in step with lib/legal/*.
 */
const body = `# ${SITE_NAME}

> ${SITE_NAME} is an AI-assisted, performance-based campaign distribution platform operated by VIGYAPANAM. It helps brands reach relevant audiences through a managed network of approved creators, publishers and communities.

Key facts:
- Campaign categories: Jobs and Recruitment; Courses and Education; Bootcamps and Skill Development; Hackathons and Competitions; AI Tools; SaaS Products; and other approved opportunities.
- Performance models: CPC/PPC, PPR, PPL, PPA, CPA and PPE, depending on the agreed campaign terms.
- Matching: AI-assisted campaign analysis and audience matching works alongside eligibility rules, operational review and performance monitoring. It does not guarantee conversions.
- Standard allocation, unless agreed otherwise in writing: 75% creator-side allocation and 25% Upclift platform commission. Payouts are processed monthly after verification and reconciliation.
- Unless expressly agreed otherwise in writing, ${SITE_NAME} is not the employer, recruiter of record, course provider, certification authority, product manufacturer, seller or guarantor of third-party opportunities.
- ${SITE_NAME} is a platform and business brand operated by VIGYAPANAM (Dehradun, Uttarakhand, India). Contact: ${CONTACT_EMAIL}

## Main pages
- [About ${SITE_NAME}](${absoluteUrl("/about")})
- [Jobs](${absoluteUrl("/jobs")})
- [Creators](${absoluteUrl("/creators")})
- [Brands](${absoluteUrl("/brands")})
- [Publisher](${absoluteUrl("/publisher")})
- [Refer & Earn](${absoluteUrl("/refer-and-earn")})
- [Contact](${absoluteUrl("/contact")})
- [Feedback](${absoluteUrl("/feedback")})

## Legal and policies
- [Terms](${absoluteUrl("/terms")}): General Terms of Use, Brand / Advertiser Terms, Creator Participation Terms, and Publisher and Network Terms
- [Privacy and Cookie Policies](${absoluteUrl("/privacy")}): Privacy Policy and Cookies and Tracking Notice
- [Policies](${absoluteUrl("/policies")}): Campaign and Promotion Standards; Earnings, Conversion Validation and Payout Policy; Brand Cancellation and Refund Policy; Disputes and Legal Jurisdiction
- [Company and Legal Contact](${absoluteUrl("/legal")})
`;

export function GET() {
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
