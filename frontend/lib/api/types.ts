export type ApiSuccess<T> = {
  success: true;
  data: T;
  meta?: Record<string, unknown>;
};

export type ApiError = {
  success: false;
  error: { code: string; message: string; details?: unknown };
};

export type User = {
  id: number;
  name: string;
  email: string;
  public_code?: string | null;
  /** Profile photo (account settings). */
  avatar_url?: string | null;
  /** Cover banner of the public creator profile. */
  cover_url?: string | null;
  /** Set once the user accepted the Terms & Conditions before onboarding. */
  terms_accepted_at?: string | null;
  /** Set for Google / LinkedIn sign-ups (they have no password of their own). */
  google_id?: string | null;
  linkedin_id?: string | null;
  creator?: Creator | null;
  employer?: { id: number; company_name?: string } | null;
  publisher_users?: Array<{
    id: number;
    role: string;
    is_active: boolean;
    publisher?: {
      id: number;
      username?: string;
      status?: string;
      display_name?: string;
      /** null until the owner finishes onboarding (undefined on an old API). */
      onboarding_completed_at?: string | null;
    } | null;
  }>;
  roles?: Array<{ name: string }>;
  /** True only when this token came from /admin/login (master dashboard). */
  admin_session?: boolean;
};

export type Creator = {
  id: number;
  handle: string;
  bio?: string | null;
  trust_tier?: string;
  accent_color?: string;
  approval_status?: string | null;
  onboarding_completed_at?: string | null;
  /** City / country / goals picked in onboarding. */
  location?: string | null;
  location_country_code?: string | null;
  goals?: string[] | null;
  audience_size_estimate?: number | null;
  social_links?: Record<string, string> | null;
  niches?: Niche[];
  /** Payout account (used only to work out profile completion). */
  payout_method?: string | null;
  payout_holder_name?: string | null;
  payout_upi_id?: string | null;
  payout_paypal_email?: string | null;
  payout_bank_name?: string | null;
  payout_account_number?: string | null;
  payout_ifsc?: string | null;
};

export type Listing = {
  id: number;
  title: string;
  company_name?: string | null;
  location_label?: string | null;
  latitude?: string | number | null;
  longitude?: string | number | null;
  country_code?: string | null;
  is_remote?: boolean;
  category?: string | null;
  type?: string;
  destination_url: string;
  ppc_rate_usd?: string | number | null;
  ppr_rate_usd?: string | number | null;
  ppa_rate_usd?: string | number | null;
  description?: string | null;
  status?: string;
  source?: string;
};

export type Niche = {
  id: number;
  code: string;
  name: string;
  group_name?: string | null;
  sort_order?: number;
};
