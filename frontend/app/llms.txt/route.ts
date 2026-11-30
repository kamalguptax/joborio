import { CONTACT_EMAIL, SITE_NAME, absoluteUrl } from "@/lib/site";

// Required so the file is generated at build time with `output: "export"` (Hostinger).
export const dynamic = "force-static";

/**
 * llms.txt — a plain Markdown guide to the site for AI assistants and crawlers
 * (format: https://llmstxt.org). Keep the facts here in step with lib/pages.ts.
 */
const body = `# ${SITE_NAME}

> ${SITE_NAME} (joborio.com) is a marketplace that connects creators and community owners with employers and brands. Creators share jobs, courses and campaigns with their audiences using tracked links, and earn when people take a qualified action. Brands and employers reach trusted communities and pay only for the outcomes they choose.

Key facts:
- Every share carries a unique tracked link, so clicks, sign-ups and actions are credited to the right creator.
- Brands pay in one of four ways: pay per click (PPC), pay per registration (PPR), pay per action (PPA) or pay per engagement (PPE).
- Creator earnings move from pending to approved to payable as actions are verified. Duplicate clicks are filtered and suspicious traffic goes to review.
- Creating a creator profile is free. Brands and employers fund the campaigns they launch.
- Four kinds of people use the platform: creators, brands, employers and publishers (community owners).

## About
- [About ${SITE_NAME}](${absoluteUrl("/about")}): what the platform is, what it believes and how it works
- [How it works](${absoluteUrl("/how-it-works")}): the journey from opportunity to tracked share to verified payout

## For creators
- [Creators](${absoluteUrl("/creators")}): how creators share opportunities and earn from qualified actions
- [Opportunities](${absoluteUrl("/opportunities")}): jobs, courses, campaigns and collaborations to share
- [Campaigns](${absoluteUrl("/campaigns")}): live brand and employer campaigns
- [Refer & Earn](${absoluteUrl("/refer-and-earn")}): invite other creators and earn a share of the platform fee
- [Leaderboard](${absoluteUrl("/leaderboard")}): top-performing creators

## For brands and employers
- [Brands](${absoluteUrl("/brands")}): campaign models, pricing and how to launch a campaign
- [Promote a post](${absoluteUrl("/promote")}): get creators to like, comment on or repost a public LinkedIn, Instagram or X post, paid per approved engagement
- [Marketplace](${absoluteUrl("/marketplace")}): where creators, employers, partners and brands find each other

## For publishers
- [Publisher](${absoluteUrl("/publisher")}): community owners, newsletters and websites that want to monetise traffic with relevant offers

## Jobs
- [Jobs](${absoluteUrl("/jobs")}): browse current job listings

## Support
- [Contact](${absoluteUrl("/contact")}): contact form for support, partnerships, billing and general questions (email: ${CONTACT_EMAIL})
- [Feedback](${absoluteUrl("/feedback")}): suggestions, problems and compliments
- [Resources](${absoluteUrl("/resources")}): guides for creators, employers and partners

## Optional
- [Privacy Policy](${absoluteUrl("/privacy")})
- [Terms & Conditions](${absoluteUrl("/terms")})
- [Payout Policy](${absoluteUrl("/payout-policy")})
`;

export function GET() {
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
