/**
 * URL and content sanitization utilities
 */

// Tracking parameters to strip from URLs (blocklist approach)
const TRACKING_PARAMS = new Set([
  // Google Analytics / Ads
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "utm_id",
  "gclid",
  "gclsrc",
  "dclid",
  "_ga",
  "_gl",
  // Facebook
  "fbclid",
  "fb_action_ids",
  "fb_action_types",
  "fb_source",
  // Microsoft / Bing
  "msclkid",
  // Mailchimp
  "mc_eid",
  "mc_cid",
  // Omeda
  "oly_enc_id",
  "oly_anon_id",
  // Yandex
  "_openstat",
  "yclid",
  // Random marketing shit
  "wickedid",
  "wickedsource",
  // Instagram
  "igshid",
  // Twitter
  "twclid",
  // Adobe
  "s_kwcid",
  // Generic tracking
  "trk",
  "trkCampaign",
  "sc_campaign",
  "sc_channel",
  "sc_content",
  // More common trackers
  "ref",
  "ref_src",
  "ref_url",
  "source",
  "campaign",
  "affiliate",
  "partner",
  // Pinterest
  "epik",
  // TikTok
  "ttclid",
  // LinkedIn
  "li_fat_id",
  // HubSpot
  "_hsenc",
  "_hsmi",
  "hsCtaTracking",
  // Marketo
  "mkt_tok",
  // Eloqua
  "elqTrackId",
  "elqTrack",
  "elqCampaignId",
]);

/**
 * Sanitize a URL by removing tracking parameters while preserving functional ones
 */
export function sanitizeUrl(url: string): string {
  try {
    const parsed = new URL(url);

    // Remove tracking params
    for (const param of [...parsed.searchParams.keys()]) {
      if (TRACKING_PARAMS.has(param.toLowerCase())) {
        parsed.searchParams.delete(param);
      }
    }

    // Remove hash if it's just a tracking fragment (empty or looks like tracking)
    if (parsed.hash && /^#[a-z0-9_-]*$/i.test(parsed.hash)) {
      // Keep meaningful anchors like #section-name but strip empty or tracking-like hashes
      const hash = parsed.hash.slice(1);
      if (!hash || TRACKING_PARAMS.has(hash.toLowerCase())) {
        parsed.hash = "";
      }
    }

    return parsed.toString();
  } catch {
    // If URL parsing fails, return as-is
    return url;
  }
}

// Patterns that indicate anti-bot/verification content
const BOT_PATTERNS = [
  /please verify you('re| are) (not a |human|a robot)/i,
  /cloudflare/i,
  /enable javascript/i,
  /browser.*check/i,
  /access denied/i,
  /captcha/i,
  /bot detection/i,
  /just a moment/i, // Cloudflare
  /checking your browser/i,
  /ray id/i, // Cloudflare
  /please wait while we verify/i,
  /security check/i,
  /ddos protection/i,
  /human verification/i,
  /prove you('re| are) human/i,
  /automated access/i,
  /unusual traffic/i,
  /robot or human/i,
  /verify you are not a robot/i,
  /complete the security check/i,
  /we need to verify/i,
  /suspicious activity/i,
  /blocked.*bot/i,
  /challenge.*page/i,
  /attention required/i,
  // Cookie consent walls
  /did someone say.*cookies/i, // Twitter/X specific
  /and its partners use cookies/i, // Twitter/X
  /accept all cookies/i,
  /cookie preferences/i,
  /cookie settings/i,
  /we use cookies/i,
  /this site uses cookies/i,
  /by clicking.*accept/i,
  /consent to.*cookies/i,
  /manage cookie/i,
  /cookie policy/i,
  /cookies help us/i,
  // Login/auth walls
  /sign in to (continue|view|access)/i,
  /log in to (continue|view|access)/i,
  /create an account to/i,
  /join.*to see/i,
];

// Minimum content length to be considered valid (very short = likely garbage)
const MIN_CONTENT_LENGTH = 100;

/**
 * Detect if content appears to be anti-bot verification garbage
 */
export function detectBotContent(text: string | null): boolean {
  if (!text) return false;

  const trimmed = text.trim();

  // Too short = suspicious
  if (trimmed.length < MIN_CONTENT_LENGTH) {
    // Check if the short content matches bot patterns
    for (const pattern of BOT_PATTERNS) {
      if (pattern.test(trimmed)) {
        return true;
      }
    }
    // Short content without bot patterns might just be a minimal page
    return false;
  }

  // Check for bot patterns in the content
  for (const pattern of BOT_PATTERNS) {
    if (pattern.test(trimmed)) {
      return true;
    }
  }

  return false;
}

/**
 * Result of content sanitization
 */
export interface SanitizedContent {
  textContent: string | null;
  description: string | null;
  content: string | null;
  wasSanitized: boolean;
}

/**
 * Sanitize scraped content by detecting and nulling bot garbage
 */
export function sanitizeContent(content: {
  textContent: string | null;
  description: string | null;
  content: string | null;
}): SanitizedContent {
  const isBotContent = detectBotContent(content.textContent);

  if (isBotContent) {
    console.log(
      "⚠️  Bot/verification content detected, nulling content fields"
    );
    return {
      textContent: null,
      description: null,
      content: null,
      wasSanitized: true,
    };
  }

  return {
    textContent: content.textContent,
    description: content.description,
    content: content.content,
    wasSanitized: false,
  };
}
