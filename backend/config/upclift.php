<?php

return [
    'platform_fee_percent' => (float) env('UPCLIFT_PLATFORM_FEE_PERCENT', 30),
    'ppc_hold_days' => (int) env('UPCLIFT_PPC_HOLD_DAYS', 5),
    'ppc_hold_days_micro' => (int) env('UPCLIFT_PPC_HOLD_DAYS_MICRO', 3),
    'click_dedup_minutes' => (int) env('UPCLIFT_CLICK_DEDUP_MINUTES', 10),
    'min_payout_usd' => (float) env('UPCLIFT_MIN_PAYOUT_USD', 10),
    'default_ppc_rate_usd' => (float) env('UPCLIFT_DEFAULT_PPC_RATE_USD', 0.01),
    'creator_link_base' => env('UPCLIFT_CREATOR_LINK_BASE', 'https://upclift.com'),
    'velocity_multiplier' => (float) env('UPCLIFT_VELOCITY_MULTIPLIER', 5),

    'frontend_url' => env('FRONTEND_URL', 'https://upclift.com'),
    /** Public host for copied /r/{token} links (not APP_URL / api.*). */
    'tracking_public_url' => env(
        'UPCLIFT_TRACKING_PUBLIC_URL',
        env('FRONTEND_URL', 'https://upclift.com'),
    ),
    'oauth_callback_path' => env('UPCLIFT_OAUTH_CALLBACK_PATH', '/auth/callback'),

    'listings_ingest_enabled' => (bool) env('UPCLIFT_LISTINGS_INGEST_ENABLED', true),
    'listings_ingest_source' => env('UPCLIFT_LISTINGS_INGEST_SOURCE', 'file'),
    'listings_ingest_file' => env('UPCLIFT_LISTINGS_INGEST_FILE', database_path('data/listings-feed.json')),
    'listings_ingest_url' => env('UPCLIFT_LISTINGS_INGEST_URL'),
    'listings_ingest_schedule_hours' => (int) env('UPCLIFT_LISTINGS_INGEST_HOURS', 2),

    'jobrapido_feed_url' => env(
        'UPCLIFT_JOBRAPIDO_FEED_URL',
        'https://feeds.whatjobs.com/vigyapanam/vigyapanam_en_IN.xml.gz'
    ),
    // Cache longer so Cloudflare rate limits (429) on feeds.whatjobs.com hurt less.
    // How long we keep our own copy of XML jobs. Jobs not seen in a successful fetch for this
    // many days (or past their own expiry date) are hidden and purged.
    // Minimum hours between live downloads of a feed while saved jobs exist (WhatJobs download limit).
    'syndication_min_fetch_hours' => (int) env('UPCLIFT_SYNDICATION_MIN_FETCH_HOURS', 2),
    'syndication_job_retention_days' => (int) env('UPCLIFT_SYNDICATION_JOB_RETENTION_DAYS', 15),
    'jobrapido_feed_cache_seconds' => (int) env('UPCLIFT_JOBRAPIDO_FEED_CACHE_SECONDS', 3600),
    'jobrapido_feed_cache_store' => env('UPCLIFT_JOBRAPIDO_FEED_CACHE_STORE', 'file'),
    'jobrapido_feed_sample_path' => env(
        'UPCLIFT_JOBRAPIDO_SAMPLE_PATH',
        storage_path('app/syndication/jobrapido_sample_IN.xml')
    ),
    'jobrapido_feed_use_sample_when_empty' => (bool) env('UPCLIFT_JOBRAPIDO_USE_SAMPLE_WHEN_EMPTY', true),
    // Max characters of each job description kept in the cached feed (shown in the creator
    // "View more" pop-up). Bigger = more detail, but more memory while the feed is parsed.
    // If a feed refresh ever runs out of memory, lower these (old values were 600 / 1200).
    'jobrapido_description_text_limit' => (int) env('UPCLIFT_JOBRAPIDO_DESC_TEXT_LIMIT', 20000),
    'jobrapido_description_html_limit' => (int) env('UPCLIFT_JOBRAPIDO_DESC_HTML_LIMIT', 40000),
    // Optional seed extras: "Name1,https://url1.xml|Name2,https://url2.xml"
    'syndication_feeds_extra' => env('UPCLIFT_SYNDICATION_FEEDS_EXTRA', ''),

    'default_ppr_rate_usd' => (float) env('UPCLIFT_DEFAULT_PPR_RATE_USD', 0.30),
    'ppr_webhook_secret' => env('UPCLIFT_PPR_WEBHOOK_SECRET', 'dev-ppr-secret'),
    'ppr_verification_hours' => (int) env('UPCLIFT_PPR_VERIFICATION_HOURS', 24),
    'ppr_hold_days' => (int) env('UPCLIFT_PPR_HOLD_DAYS', 3),
    'ppr_allow_nano_tier' => (bool) env('UPCLIFT_PPR_ALLOW_NANO', false),
    'ppr_max_per_creator_hour' => (int) env('UPCLIFT_PPR_MAX_PER_HOUR', 20),
    'ppr_disposable_domains' => [
        'mailinator.com',
        'guerrillamail.com',
        'tempmail.com',
        '10minutemail.com',
    ],

    'default_ppa_rate_usd' => (float) env('UPCLIFT_DEFAULT_PPA_RATE_USD', 5.00),
    'ppa_webhook_secret' => env('UPCLIFT_PPA_WEBHOOK_SECRET', 'dev-ppa-secret'),
    'ppa_hold_days' => (int) env('UPCLIFT_PPA_HOLD_DAYS', 7),
    'ppa_allow_below_mid' => (bool) env('UPCLIFT_PPA_ALLOW_BELOW_MID', false),

    'auto_payout_enabled' => (bool) env('UPCLIFT_AUTO_PAYOUT_ENABLED', true),
    'dev_geo_country' => env('UPCLIFT_DEV_GEO_COUNTRY', 'IN'),

    'referral' => [
        'bonus_usd' => (float) env('UPCLIFT_REFERRAL_BONUS_USD', 5),
        'bonus_threshold_approved_usd' => (float) env('UPCLIFT_REFERRAL_BONUS_THRESHOLD_USD', 10),
        'override_percent' => (float) env('UPCLIFT_REFERRAL_OVERRIDE_PERCENT', 3),
        'override_months' => (int) env('UPCLIFT_REFERRAL_OVERRIDE_MONTHS', 2),
        'hold_days' => (int) env('UPCLIFT_REFERRAL_HOLD_DAYS', 3),
    ],

    'ai_studio' => [
        'monthly_cap' => (int) env('UPCLIFT_AI_STUDIO_MONTHLY_CAP', 5),
    ],

    /*
     * Last warning before an admin disables a creator / publisher account.
     *  - required:     disabling needs a warning that was sent earlier.
     *  - min_hours:    hours the user gets between the warning and the disable (0 = no wait).
     *  - allow_skip:   lets an admin pass skip_warning=true for emergencies (off by default).
     *  - valid_days:   a warning older than this no longer counts (user must be warned again).
     */
    'final_warning' => [
        'required' => (bool) env('UPCLIFT_FINAL_WARNING_REQUIRED', true),
        'min_hours' => (int) env('UPCLIFT_FINAL_WARNING_MIN_HOURS', 24),
        'allow_skip' => (bool) env('UPCLIFT_FINAL_WARNING_ALLOW_SKIP', false),
        'valid_days' => (int) env('UPCLIFT_FINAL_WARNING_VALID_DAYS', 30),
    ],

    'notifications' => [
        'email_enabled' => (bool) env('UPCLIFT_NOTIFICATION_EMAIL_ENABLED', true),
        'email_skip_types' => [],
        // Read notifications are deleted this many days after they were read.
        // Unread notifications are never deleted.
        'read_retention_days' => (int) env('UPCLIFT_NOTIFICATION_READ_RETENTION_DAYS', 15),
    ],

    'website_tracking' => [
        'pageview_dedup_minutes' => (int) env('UPCLIFT_WEBTRACK_DEDUP_MINUTES', 2),
    ],

    'google_maps' => [
        'enabled' => (bool) env('UPCLIFT_GOOGLE_MAPS_ENABLED', true),
        'api_key' => env('GOOGLE_MAPS_API_KEY', ''),
        'geolocation_tracking' => (bool) env('UPCLIFT_GEOLOCATION_TRACKING', true),
    ],

    'employer_programs' => [
        // When true, new employer programs go live immediately (no admin approval gate).
        'auto_activate' => (bool) env('UPCLIFT_EMPLOYER_PROGRAMS_AUTO_ACTIVATE', true),
    ],

    'disputes' => [
        'employer_pause_rate' => (float) env('UPCLIFT_DISPUTE_EMPLOYER_PAUSE_RATE', 0.20),
        'creator_review_rate' => (float) env('UPCLIFT_DISPUTE_CREATOR_REVIEW_RATE', 0.15),
        'rate_window_days' => (int) env('UPCLIFT_DISPUTE_RATE_WINDOW_DAYS', 90),
    ],

    'trust_tier' => [
        'micro_clicks' => (int) env('UPCLIFT_TRUST_MICRO_CLICKS', 1000),
        'micro_active_days' => (int) env('UPCLIFT_TRUST_MICRO_ACTIVE_DAYS', 30),
        'mid_clicks' => (int) env('UPCLIFT_TRUST_MID_CLICKS', 5000),
        'mid_active_days' => (int) env('UPCLIFT_TRUST_MID_ACTIVE_DAYS', 60),
        'mid_max_invalid_rate' => (float) env('UPCLIFT_TRUST_MID_MAX_INVALID_RATE', 0.05),
    ],
];