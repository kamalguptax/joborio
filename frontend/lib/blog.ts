/**
 * Blog content. Posts live here so the blog works on the static export (Hostinger)
 * with no backend. To add a post, add one object to POSTS - the list page, the detail
 * page, the sitemap and the related-posts block all pick it up.
 */

export type BlogBlock =
  | { t: "p"; text: string }
  | { t: "h2"; text: string }
  | { t: "h3"; text: string }
  | { t: "ul"; items: string[] }
  | { t: "ol"; items: string[] }
  | { t: "quote"; text: string; cite?: string }
  | { t: "tip"; title: string; text: string }
  | { t: "image"; src: string; alt?: string; caption?: string }
  | { t: "html"; html: string };

export const BLOG_BLOCK_TYPES: Array<BlogBlock["t"]> = [
  "p",
  "h2",
  "h3",
  "ul",
  "ol",
  "quote",
  "tip",
  "image",
];

export function emptyBlogBlock(type: BlogBlock["t"] = "p"): BlogBlock {
  switch (type) {
    case "h2":
    case "h3":
    case "p":
      return { t: type, text: "" };
    case "ul":
    case "ol":
      return { t: type, items: [""] };
    case "quote":
      return { t: "quote", text: "", cite: "" };
    case "tip":
      return { t: "tip", title: "Tip", text: "" };
    case "image":
      return { t: "image", src: "", alt: "", caption: "" };
    case "html":
      return { t: "html", html: "" };
  }
}

/** Default seed categories — live list comes from the API. */
export type BlogCategory = string;

export const BLOG_CATEGORIES: BlogCategory[] = [
  "Creators",
  "Brands",
  "Earnings",
  "Guides",
  "Platform",
];

export type BlogPost = {
  slug: string;
  title: string;
  excerpt: string;
  category: BlogCategory;
  /** ISO date, yyyy-mm-dd */
  date: string;
  author: { name: string; role: string };
  /** Optional photo in /public (e.g. "/images/blog/my-post.webp"). Falls back to generated cover art. */
  image?: string;
  tags: string[];
  featured?: boolean;
  /** Rich HTML body from the admin editor (preferred when present). */
  content_html?: string | null;
  body: BlogBlock[];
};

const TEAM = { name: "Upclift Editorial", role: "Product & community team" };

export const POSTS: BlogPost[] = [
  {
    slug: "how-creators-earn-on-upclift",
    title: "How creators earn on Upclift, from first share to payout",
    excerpt:
      "A plain walkthrough of what happens after you share an opportunity: tracking, verification, and when the money reaches you.",
    category: "Earnings",
    date: "2026-11-24",
    author: TEAM,
    tags: ["earnings", "tracking", "payouts"],
    featured: true,
    body: [
      {
        t: "p",
        text: "If you are new to Upclift, the earning model can feel like a black box. You share something, people click, and later there is money in your wallet. This guide opens the box and shows each step in order, so you know what to expect and where to look when something seems off.",
      },
      { t: "h2", text: "Every share carries your own link" },
      {
        t: "p",
        text: "When you pick an opportunity and share it, Upclift creates a link that belongs to you. That link is how a click, a sign-up or an application is traced back to your profile. Share the link as it is. If it is shortened, edited or pasted without the full address, the trail can break and the action may not be credited.",
      },
      { t: "h2", text: "What counts as a qualified action" },
      {
        t: "p",
        text: "Not every click is paid. Brands pay for actions that are real, so each campaign lists the action it rewards. Read this before you promote a campaign.",
      },
      {
        t: "ul",
        items: [
          "A verified click from a real visitor, where the campaign pays per click.",
          "A completed registration, where the campaign pays per sign-up.",
          "An application or a similar step, where the campaign pays per conversion.",
        ],
      },
      { t: "h2", text: "Verification takes a little time" },
      {
        t: "p",
        text: "Actions first appear as pending. Upclift checks them for duplicates, bot traffic and self-clicks before they move to approved. This protects brands, and it protects honest creators too, because a clean network keeps campaigns coming.",
      },
      {
        t: "tip",
        title: "Do not click your own links",
        text: "Testing your own link from another account or device can be flagged as self-traffic. Open it once in a private window to confirm it works, then leave it alone.",
      },
      { t: "h2", text: "From approved to paid" },
      {
        t: "ol",
        items: [
          "Your approved earnings move into your wallet balance.",
          "You add or confirm your payout account in your profile settings.",
          "You request a withdrawal once your balance reaches the minimum shown in your wallet.",
          "Upclift processes the request and the transaction appears in your history.",
        ],
      },
      {
        t: "p",
        text: "Keep your payout details accurate. A wrong account number is the most common reason a withdrawal is delayed, and it is the easiest one to avoid.",
      },
      { t: "h2", text: "Where to check your numbers" },
      {
        t: "p",
        text: "Your dashboard shows clicks, registrations and earnings for each campaign, and the wallet shows pending, approved and paid amounts separately. If the numbers do not match what you expect, compare the campaign rules first, then contact support with the campaign name and the date.",
      },
    ],
  },
  {
    slug: "write-a-post-people-actually-click",
    title: "How to write a post that people actually click",
    excerpt:
      "Five habits that separate shares that earn from shares that get scrolled past, with examples you can adapt today.",
    category: "Creators",
    date: "2026-11-19",
    author: TEAM,
    tags: ["content", "sharing", "audience"],
    body: [
      {
        t: "p",
        text: "Most people do not ignore a share because it is bad. They ignore it because it does not tell them why it matters to them. The best-performing shares are specific, honest and short. Here is how to write that way.",
      },
      { t: "h2", text: "Start with the reader, not the brand" },
      {
        t: "p",
        text: "Nobody wakes up wanting to click a link. They want a better job, a useful course or a way to earn on the side. Lead with the outcome your audience cares about, then show the opportunity as the way to get it.",
      },
      {
        t: "quote",
        text: "Say what it does for them in the first line. The link comes second.",
      },
      { t: "h2", text: "Be specific" },
      {
        t: "p",
        text: "A vague line such as \"great opportunity, apply now\" gives nobody a reason to act. Compare it with a line that names the role, the city, who it suits and what to do next. The second one filters for the right people, and the right people are the ones who convert.",
      },
      { t: "h2", text: "Five habits that help" },
      {
        t: "ol",
        items: [
          "Pick opportunities your own audience would genuinely want.",
          "Write one clear sentence about who it is for.",
          "Add one honest detail, such as the deadline or the requirement.",
          "Use a single call to action and a single link.",
          "Post when your audience is online, not when it is convenient for you.",
        ],
      },
      {
        t: "tip",
        title: "Trust compounds",
        text: "If you only share things you would send to a friend, your audience learns that your posts are worth opening. That habit is worth more than any single viral share.",
      },
      { t: "h2", text: "Keep a simple record" },
      {
        t: "p",
        text: "After each share, note what you wrote and how it performed. Within a few weeks you will see which openings, formats and times work for your audience, and you can repeat them on purpose.",
      },
    ],
  },
  {
    slug: "brief-your-first-campaign",
    title: "Briefing your first creator campaign: a checklist for brands",
    excerpt:
      "A good brief saves weeks. Here is what to decide before you launch, so the right creators pick it up and results are easy to read.",
    category: "Brands",
    date: "2026-11-12",
    author: TEAM,
    tags: ["brands", "campaigns", "planning"],
    body: [
      {
        t: "p",
        text: "Campaigns rarely underperform because of the creators. They underperform because the brief left too much to guess. Before you open the campaign wizard, settle the points below and the rest becomes much easier.",
      },
      { t: "h2", text: "Decide the one action you are paying for" },
      {
        t: "p",
        text: "Pick a single rewarded action: a click, a registration or an application. Mixing several in one campaign makes results hard to compare and makes it unclear to creators what they are working toward.",
      },
      { t: "h2", text: "Describe the audience in plain words" },
      {
        t: "p",
        text: "Say who the offer is for, where they live and what they care about. Creators decide in seconds whether a campaign fits their community, so a clear audience line gets you the right match instead of the most clicks.",
      },
      { t: "h2", text: "Pre-launch checklist" },
      {
        t: "ul",
        items: [
          "The landing page loads fast on a phone and matches the campaign promise.",
          "The reward per action is fair for the effort involved.",
          "Start and end dates are set, with a budget you are comfortable with.",
          "You have a few lines of approved copy creators can adapt.",
          "You know which number you will look at first when results arrive.",
        ],
      },
      {
        t: "tip",
        title: "Start small, then scale",
        text: "Launch with a modest budget, read the first results, and adjust the reward or the audience before you commit more. A short test teaches more than a long guess.",
      },
      { t: "h2", text: "Reading the results" },
      {
        t: "p",
        text: "Look at verified actions first, then at the cost of each one, then at which creators drove them. Those three views tell you whether to raise the reward, narrow the audience or simply run the same campaign longer.",
      },
    ],
  },
  {
    slug: "build-a-profile-that-builds-trust",
    title: "Build a creator profile that builds trust",
    excerpt:
      "Your public profile is often the first thing a brand or follower sees. These small changes make it clearer and more credible.",
    category: "Creators",
    date: "2026-11-06",
    author: TEAM,
    tags: ["profile", "trust", "onboarding"],
    body: [
      {
        t: "p",
        text: "Your profile is a short introduction that works while you are offline. A complete, honest profile helps brands choose you and helps your audience feel safe clicking what you share.",
      },
      { t: "h2", text: "What to fill in first" },
      {
        t: "ol",
        items: [
          "A clear photo and a name your audience recognises.",
          "A one-line bio that says who you help and how.",
          "The platforms where your audience actually is, with working links.",
          "Your niche, so campaigns that fit you can find you.",
        ],
      },
      { t: "h2", text: "Keep it accurate" },
      {
        t: "p",
        text: "Only list accounts you own and describe your audience as it really is. Brands check, and inflated numbers cost you the next campaign. A smaller, engaged audience that matches the offer is a better pitch than a big one that does not.",
      },
      {
        t: "quote",
        text: "A profile that is easy to believe is easier to say yes to.",
      },
      { t: "h2", text: "Revisit it every few months" },
      {
        t: "p",
        text: "Your audience and your niche change. Update your links, bio and niche when they do, and check that your payout details are still correct.",
      },
    ],
  },
  {
    slug: "choosing-opportunities-for-your-audience",
    title: "Choosing opportunities that fit your audience",
    excerpt:
      "More shares do not mean more earnings. A short framework for picking the opportunities your community will actually act on.",
    category: "Guides",
    date: "2026-10-29",
    author: TEAM,
    tags: ["opportunities", "strategy", "niche"],
    body: [
      {
        t: "p",
        text: "It is tempting to share everything that pays. In practice, a smaller set of well-matched opportunities earns more and keeps your audience paying attention. Use the questions below before you hit share.",
      },
      { t: "h2", text: "Four questions to ask" },
      {
        t: "ol",
        items: [
          "Would I send this to someone I know?",
          "Is it clear who it is for and what they need to do?",
          "Is the reward worth my audience's time, not just mine?",
          "Does it fit what I normally talk about?",
        ],
      },
      { t: "h2", text: "Match by niche, then by timing" },
      {
        t: "p",
        text: "Start with your niche. A student-focused audience wants different things from working professionals. Then think about timing: openings with a close date create natural urgency, and evergreen guides work well when you share them again later.",
      },
      {
        t: "tip",
        title: "Say no more often",
        text: "Skipping an opportunity that does not fit protects the trust that makes your other shares work.",
      },
      { t: "h2", text: "Review monthly" },
      {
        t: "p",
        text: "Once a month, look at which opportunities earned and which did not. Share more of the first kind. This one habit tends to improve results faster than any new tactic.",
      },
    ],
  },
  {
    slug: "how-link-tracking-and-verification-work",
    title: "How link tracking and verification work",
    excerpt:
      "A short explainer on how Upclift credits an action to the right creator, and what we do to keep the numbers honest.",
    category: "Platform",
    date: "2026-10-21",
    author: TEAM,
    tags: ["tracking", "verification", "trust"],
    body: [
      {
        t: "p",
        text: "Payments only make sense if the numbers are trustworthy. This is a plain-language look at how credit is assigned and why some actions are held back for review.",
      },
      { t: "h2", text: "One link, one creator" },
      {
        t: "p",
        text: "Every shared link includes an identifier tied to the creator who shared it. When a visitor arrives, the identifier is recorded, and if they later complete the rewarded action it is credited to that creator.",
      },
      { t: "h2", text: "Why some actions stay pending" },
      {
        t: "ul",
        items: [
          "The same person or device repeating an action.",
          "Traffic that looks automated.",
          "Clicks that come from the creator's own account.",
          "Actions that do not meet the campaign's stated rules.",
        ],
      },
      {
        t: "p",
        text: "Held actions are reviewed rather than discarded. Most pending items clear on their own once checks finish, and genuine ones are approved.",
      },
      {
        t: "tip",
        title: "If something looks wrong",
        text: "Note the campaign, the date and what you expected, then contact support. Specific details let us look into it much faster.",
      },
      { t: "h2", text: "Why this is good for you" },
      {
        t: "p",
        text: "Brands keep funding campaigns only when results are real. Clean tracking means more campaigns, fairer rewards and fewer disputes for everyone on the platform.",
      },
    ],
  },
  {
    slug: "get-your-first-payout-without-delays",
    title: "Get your first payout without delays",
    excerpt:
      "Most payout delays come from the same few avoidable mistakes. Here is how to set up once and get paid smoothly.",
    category: "Earnings",
    date: "2026-10-14",
    author: TEAM,
    tags: ["payouts", "wallet", "setup"],
    body: [
      {
        t: "p",
        text: "Waiting on money is stressful, and the cause is usually small. Check these things before you request your first withdrawal and it should go through without a hitch.",
      },
      { t: "h2", text: "Before you withdraw" },
      {
        t: "ul",
        items: [
          "Your payout account details are added and match your name exactly.",
          "Your balance has reached the minimum shown in your wallet.",
          "The earnings you expect are approved, not still pending.",
          "Your profile is complete, so no verification step is waiting on you.",
        ],
      },
      { t: "h2", text: "Pending is not lost" },
      {
        t: "p",
        text: "New earnings start as pending while checks run. They do not count toward your withdrawable balance until they are approved, so a short wait after a busy campaign is normal.",
      },
      { t: "h2", text: "After you request" },
      {
        t: "p",
        text: "The request appears in your transaction history. If its status changes or you need to correct a detail, you will see it there. Keep the reference handy in case you need to contact support.",
      },
      {
        t: "tip",
        title: "Double-check once",
        text: "Re-reading your payout details takes a minute and prevents the most common delay.",
      },
    ],
  },
  {
    slug: "why-brands-work-with-creators",
    title: "Why more brands are working with creators to find people",
    excerpt:
      "Trust travels through communities. A look at why creator-led reach often beats traditional ads for hiring and growth.",
    category: "Brands",
    date: "2026-10-07",
    author: TEAM,
    tags: ["brands", "trust", "reach"],
    body: [
      {
        t: "p",
        text: "People act on recommendations from voices they already trust. That simple fact is why many brands now reach candidates and customers through creators instead of relying only on ads.",
      },
      { t: "h2", text: "Reach that comes with context" },
      {
        t: "p",
        text: "A creator knows their audience. When they share an opportunity, they explain why it fits, in their own words and format. That context does work an ad cannot do in a few seconds.",
      },
      { t: "h2", text: "You pay for results, not promises" },
      {
        t: "p",
        text: "On Upclift, brands reward verified actions. That keeps spending tied to outcomes and gives creators a clear reason to focus on quality rather than volume.",
      },
      {
        t: "quote",
        text: "When rewards follow real actions, everyone is pulling in the same direction.",
      },
      { t: "h2", text: "Where it works best" },
      {
        t: "ul",
        items: [
          "Hiring for roles where community and reputation matter.",
          "Launching a course, tool or service to a defined audience.",
          "Reaching people in cities or niches that are hard to target otherwise.",
        ],
      },
      {
        t: "p",
        text: "If you are curious, start with a small campaign, review the verified results, and expand with the creators who perform.",
      },
    ],
  },
];

/* ---------------------------------- helpers ---------------------------------- */

export function getAllPosts(): BlogPost[] {
  return [...POSTS].sort((a, b) => (a.date < b.date ? 1 : -1));
}

export function getPost(slug: string): BlogPost | undefined {
  return POSTS.find((p) => p.slug === slug);
}

export function getFeaturedPost(): BlogPost {
  const all = getAllPosts();
  return all.find((p) => p.featured) ?? all[0];
}

/** Same-category posts first, then by shared tags, then newest. */
export function getRelatedPosts(slug: string, limit = 3): BlogPost[] {
  const current = getPost(slug);
  if (!current) return [];
  return getAllPosts()
    .filter((p) => p.slug !== slug)
    .map((p) => ({
      p,
      score:
        (p.category === current.category ? 3 : 0) +
        p.tags.filter((t) => current.tags.includes(t)).length,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.p);
}

export function getAdjacentPosts(slug: string): { prev?: BlogPost; next?: BlogPost } {
  const all = getAllPosts();
  const i = all.findIndex((p) => p.slug === slug);
  if (i === -1) return {};
  return { prev: all[i + 1], next: all[i - 1] };
}

/** ~220 words per minute, minimum one minute. */
export function readingMinutes(post: BlogPost): number {
  const html = (post.content_html || "").trim();
  const fromHtml = html
    ? html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
    : "";
  const fromBlocks = post.body
    .map((b) => {
      if (b.t === "html") return b.html.replace(/<[^>]+>/g, " ");
      if (b.t === "ul" || b.t === "ol") return b.items.join(" ");
      if (b.t === "tip") return `${b.title} ${b.text}`;
      if (b.t === "image") return `${b.alt ?? ""} ${b.caption ?? ""}`;
      return "text" in b ? b.text : "";
    })
    .join(" ");
  const words = `${fromHtml} ${fromBlocks}`
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}

export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

export function getHeadings(post: BlogPost): { id: string; text: string }[] {
  const fromBlocks = post.body
    .filter((b): b is { t: "h2"; text: string } => b.t === "h2")
    .map((b) => ({ id: slugifyHeading(b.text), text: b.text }));

  const html =
    (post.content_html || "").trim() ||
    post.body
      .filter((b): b is { t: "html"; html: string } => b.t === "html")
      .map((b) => b.html)
      .join("\n");

  if (!html) return fromBlocks;

  const matches = [...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi)];
  const fromHtml = matches.map((m) => {
    const text = m[1].replace(/<[^>]+>/g, "").trim();
    return { id: slugifyHeading(text), text };
  }).filter((h) => h.text);

  return fromHtml.length ? fromHtml : fromBlocks;
}

export function formatPostDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export const blogPath = (slug: string) => `/blog/${slug}`;
