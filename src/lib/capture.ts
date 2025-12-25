import puppeteer, { type Browser, type Page } from "puppeteer";
import { mkdir, writeFile } from "node:fs/promises";
import { join, extname } from "node:path";
import { createHash } from "node:crypto";
import { z } from "zod";

// Data directory paths
const DATA_DIR = join(process.cwd(), "data");
const THUMBNAILS_DIR = join(DATA_DIR, "thumbnails");
const IMAGES_DIR = join(DATA_DIR, "images");

// Thumbnail config
const VIEWPORT = { width: 1280, height: 800 };
const MAX_IMAGES = 10;
const MIN_IMAGE_SIZE = 100; // Skip images smaller than 100px

// Feature flags from env
const CAPTURE_IMAGES = process.env.CAPTURE_IMAGES === "true";

// Capture result schema
export const CaptureResultSchema = z.object({
  thumbnail: z.string().nullable(),
  images: z.array(z.string()),
  html: z.string(),
});

export type CaptureResult = z.infer<typeof CaptureResultSchema>;

// Ensure data directories exist
async function ensureDataDirs(bookmarkId: string): Promise<void> {
  await mkdir(THUMBNAILS_DIR, { recursive: true });
  if (CAPTURE_IMAGES) {
    await mkdir(join(IMAGES_DIR, bookmarkId), { recursive: true });
  }
}

// Generate a hash for URL-based IDs
export function hashUrl(url: string): string {
  return createHash("sha256").update(url).digest("hex").slice(0, 16);
}

// Get file extension from URL or content-type
function getImageExtension(url: string, contentType?: string): string {
  // Try from content-type first
  if (contentType) {
    const match = contentType.match(/image\/(jpeg|jpg|png|gif|webp|svg)/i);
    if (match) {
      return match[1] === "jpeg" ? ".jpg" : `.${match[1]}`;
    }
  }

  // Try from URL
  const urlPath = new URL(url).pathname;
  const ext = extname(urlPath).toLowerCase();
  if ([".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg"].includes(ext)) {
    return ext;
  }

  // Default to jpg
  return ".jpg";
}

// Download an image and save locally
async function downloadImage(
  imageUrl: string,
  savePath: string
): Promise<boolean> {
  try {
    const response = await fetch(imageUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
      },
    });

    if (!response.ok) return false;

    const contentType = response.headers.get("content-type");
    if (!contentType?.startsWith("image/")) return false;

    const buffer = await response.arrayBuffer();
    const ext = getImageExtension(imageUrl, contentType);
    const fullPath = savePath + ext;

    await writeFile(fullPath, Buffer.from(buffer));
    return true;
  } catch {
    return false;
  }
}

// Extract image URLs from page
async function extractImageUrls(page: Page): Promise<string[]> {
  const images = await page.evaluate((minSize: number) => {
    const imgs = Array.from(document.querySelectorAll("img"));
    return imgs
      .filter((img) => {
        // Skip tiny images (likely icons/tracking pixels)
        const width = img.naturalWidth || img.width;
        const height = img.naturalHeight || img.height;
        if (width < minSize && height < minSize) return false;

        // Must have a src
        if (!img.src) return false;

        // Skip data URIs (too large to store efficiently)
        if (img.src.startsWith("data:")) return false;

        // Skip common tracking/placeholder patterns
        const src = img.src.toLowerCase();
        if (
          src.includes("pixel") ||
          src.includes("tracking") ||
          src.includes("spacer") ||
          src.includes("1x1")
        ) {
          return false;
        }

        return true;
      })
      .map((img) => img.src);
  }, MIN_IMAGE_SIZE);

  // Dedupe and limit
  return [...new Set(images)].slice(0, MAX_IMAGES);
}

// Dismiss GitHub promotional banners and interstitials
async function dismissGitHubBanners(page: Page): Promise<void> {
  try {
    // First, try to close any modals/overlays
    await page.evaluate(() => {
      // Close buttons for modals
      const closeSelectors = [
        '[aria-label="Close"]',
        '[aria-label="Close dialog"]',
        "[data-close-dialog]",
        "button.close-button",
        ".modal-close",
        '[class*="close"][role="button"]',
        // Escape key target elements
        '[data-hotkey="Escape"]',
      ];

      for (const selector of closeSelectors) {
        const btns = document.querySelectorAll(selector);
        for (const btn of btns) {
          try {
            (btn as HTMLElement).click();
          } catch {}
        }
      }

      // Remove any full-page overlays/modals
      const overlaySelectors = [
        '[role="dialog"]',
        '[aria-modal="true"]',
        ".Overlay",
        ".modal",
        ".modal-backdrop",
        '[class*="overlay"]',
        // GitHub-specific
        ".js-signup-prompt",
        ".signup-prompt",
      ];

      for (const selector of overlaySelectors) {
        const elements = document.querySelectorAll(selector);
        for (const el of elements) {
          (el as HTMLElement).remove();
        }
      }

      // Hide promotional banners (Gartner, signup prompts, etc.)
      const bannersToHide = [
        // Top promotional bar
        '[data-analytics-visible="true"]',
        ".js-notice",
        ".flash",
        // Marketing banners
        '[class*="marketing"]',
        '[class*="promo"]',
        // Generic announcement banners
        ".announcement-banner",
      ];

      for (const selector of bannersToHide) {
        const elements = document.querySelectorAll(selector);
        for (const el of elements) {
          const style = window.getComputedStyle(el);
          const isOverlay =
            style.position === "fixed" ||
            style.position === "sticky" ||
            parseInt(style.zIndex) > 100;
          if (isOverlay) {
            (el as HTMLElement).style.display = "none";
          }
        }
      }

      // Re-enable scrolling if it was disabled by modal
      document.body.style.overflow = "";
      document.documentElement.style.overflow = "";
    });

    // Press Escape to close any remaining modals
    await page.keyboard.press("Escape");
    await new Promise((r) => setTimeout(r, 300));

    // Wait for repo content to be visible (indicates main page loaded)
    await page
      .waitForSelector(
        "[data-hpc], article.markdown-body, .repository-content, .Box-body",
        {
          timeout: 5000,
        }
      )
      .catch(() => {
        // Not a repo page or content not found, continue anyway
      });
  } catch {
    // Best effort
  }
}

// Try to dismiss subscription/newsletter modals
async function dismissSubscriptionModals(page: Page): Promise<void> {
  const dismissed = await page.evaluate(() => {
    // Common dismissal button texts for subscription/newsletter modals
    const dismissTexts = [
      "no, thanks",
      "no thanks",
      "no, thank you",
      "no thank you",
      "maybe later",
      "not now",
      "not interested",
      "i'm not interested",
      "skip",
      "skip this",
      "no, i'm good",
      "no i'm good",
      "continue to site",
      "continue without",
      "dismiss",
      "close",
      "remind me later",
      "i'll pass",
      "i don't want",
      "don't show",
      "x", // Single X button text
    ];

    // Find and click dismissal buttons
    // Include elements with close/dismiss classes (case-insensitive)
    // Also grab clickable-looking elements inside modals/dialogs
    const buttons = Array.from(
      document.querySelectorAll(
        [
          "button",
          "[role='button']",
          "a",
          "[class*='close' i]",
          "[class*='dismiss' i]",
          "[class*='decline' i]",
          // Elements inside modals that might be clickable dismiss buttons
          "[role='dialog'] div",
          "[aria-modal='true'] div",
          "[class*='modal' i] div",
          "[class*='popup' i] div",
        ].join(", ")
      )
    );

    // Sort by text length - shorter text = more likely the actual button, not a parent container
    const candidates = buttons
      .map((btn) => ({
        el: btn as HTMLElement,
        text: (btn.textContent || "").toLowerCase().trim(),
        ariaLabel: (btn.getAttribute("aria-label") || "").toLowerCase(),
      }))
      .filter((b) => {
        // Text must be reasonably short (actual buttons, not parent containers)
        if (b.text.length > 50) return false;

        // Check text content or aria-label matches
        return (
          dismissTexts.some((t) => b.text === t || b.text.includes(t)) ||
          dismissTexts.some((t) => b.ariaLabel.includes(t))
        );
      })
      .sort((a, b) => a.text.length - b.text.length);

    for (const { el } of candidates) {
      const style = window.getComputedStyle(el);
      if (style.display !== "none" && style.visibility !== "hidden") {
        el.click();
        return true;
      }
    }

    // Also try to find and remove common subscription modal containers
    const modalSelectors = [
      '[class*="newsletter" i][class*="modal" i]',
      '[class*="subscribe" i][class*="modal" i]',
      '[class*="popup" i][class*="subscribe" i]',
      '[class*="popup" i][class*="newsletter" i]',
      '[class*="email" i][class*="modal" i]',
      '[class*="signup" i][class*="modal" i]',
      '[id*="newsletter" i]',
      '[id*="subscribe" i][role="dialog"]',
      '[data-modal*="newsletter" i]',
      '[data-modal*="subscribe" i]',
      // Common popup providers
      '[class*="ecomsend" i]',
      '[class*="klaviyo" i]',
      '[class*="mailchimp" i]',
      '[class*="optinmonster" i]',
      '[class*="privy" i]',
      '[class*="sumo" i]',
      '[data-testid="modal"][class*="pp-modal" i]',
      ".react-responsive-modal-modal",
    ];

    for (const selector of modalSelectors) {
      try {
        const modals = document.querySelectorAll(selector);
        for (const modal of modals) {
          // Check if it looks like an overlay
          const style = window.getComputedStyle(modal);
          if (
            style.position === "fixed" ||
            style.position === "absolute" ||
            parseInt(style.zIndex) > 100
          ) {
            (modal as HTMLElement).remove();
            return true;
          }
        }
      } catch {
        // Selector might be invalid, skip
      }
    }

    return false;
  });

  if (dismissed) {
    // Wait for modal close animation
    await new Promise((r) => setTimeout(r, 500));
  }
}

// Try to dismiss cookie banners
async function dismissCookieBanners(page: Page): Promise<void> {
  // First try clicking by evaluating in page context (works better for text matching)
  const clickedByText = await page.evaluate(() => {
    const acceptTexts = [
      "accept all",
      "accept cookies",
      "accept",
      "allow all",
      "allow",
      "i agree",
      "agree",
      "got it",
      "ok",
      "okay",
      "refuse non-essential",
    ];

    const buttons = Array.from(
      document.querySelectorAll("button, [role='button'], a")
    );
    for (const btn of buttons) {
      const text = (btn.textContent || "").toLowerCase().trim();
      if (acceptTexts.some((t) => text.includes(t))) {
        (btn as HTMLElement).click();
        return true;
      }
    }
    return false;
  });

  if (clickedByText) {
    await new Promise((r) => setTimeout(r, 1000));
    return;
  }

  // Fallback to CSS selectors
  const acceptButtonSelectors = [
    // Twitter/X specific - they use data-testid
    '[data-testid="xMigrationBottomBar"] button',
    '[data-testid="cookie-banner-accept"]',
    // Common class/id patterns
    '[id*="accept"][id*="cookie" i]',
    '[id*="cookie"][id*="accept" i]',
    '[class*="accept"][class*="cookie" i]',
    '[data-testid*="accept" i]',
    '[data-testid*="cookie-accept" i]',
    // OneTrust (very common)
    "#onetrust-accept-btn-handler",
    ".onetrust-accept-btn-handler",
    // Cookiebot
    "#CybotCookiebotDialogBodyLevelButtonLevelOptinAllowAll",
    "#CybotCookiebotDialogBodyButtonAccept",
    // TrustArc
    ".trustarc-agree-btn",
    // Generic patterns
    '[aria-label*="accept"][aria-label*="cookie" i]',
    '[aria-label*="consent" i]',
    ".cookie-consent-accept",
    ".cookie-accept",
    ".consent-accept",
    "#cookie-accept",
    "#accept-cookies",
  ];

  // Also try to hide common cookie banner containers
  const bannerSelectors = [
    "#onetrust-consent-sdk",
    "#CybotCookiebotDialog",
    '[class*="cookie-banner" i]',
    '[class*="cookie-consent" i]',
    '[class*="gdpr" i]',
    '[id*="cookie-banner" i]',
    '[id*="cookie-consent" i]',
    '[aria-label*="cookie" i][role="dialog"]',
  ];

  try {
    // First try clicking accept buttons
    for (const selector of acceptButtonSelectors) {
      try {
        const button = await page.$(selector);
        if (button) {
          await button.click();
          // Wait a bit for the banner to disappear
          await page.waitForFunction(
            (sel) => !document.querySelector(sel),
            { timeout: 1000 },
            selector
          );
          return; // Success, exit
        }
      } catch {
        // Selector didn't match or click failed, try next
      }
    }

    // If no buttons worked, try hiding banners directly
    await page.evaluate((selectors: string[]) => {
      for (const selector of selectors) {
        const elements = document.querySelectorAll(selector);
        for (const el of elements) {
          (el as HTMLElement).style.display = "none";
        }
      }
    }, bannerSelectors);
  } catch {
    // Cookie dismissal is best-effort, don't fail the whole capture
  }
}

// Browser singleton for reuse
let browserInstance: Browser | null = null;

async function getBrowser(): Promise<Browser> {
  if (!browserInstance || !browserInstance.connected) {
    browserInstance = await puppeteer.launch({
      headless: true,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
      ],
    });
  }
  return browserInstance;
}

// Clean up browser on process exit
process.on("exit", () => {
  browserInstance?.close();
});

/**
 * Capture a URL: take thumbnail, optionally extract and download images, get HTML
 *
 * Set CAPTURE_IMAGES=true to enable image downloading
 */
export async function captureUrl(
  url: string,
  bookmarkId?: string
): Promise<CaptureResult> {
  const id = bookmarkId || hashUrl(url);
  await ensureDataDirs(id);

  const browser = await getBrowser();
  const page = await browser.newPage();

  try {
    // Set viewport
    await page.setViewport(VIEWPORT);

    // Navigate and wait for network to settle
    await page.goto(url, {
      waitUntil: "networkidle2",
      timeout: 30000,
    });

    // Try to dismiss cookie banners before thumbnail
    await dismissCookieBanners(page);

    // Try to dismiss subscription modals - retry a few times for delayed popups
    for (let attempt = 0; attempt < 3; attempt++) {
      await dismissSubscriptionModals(page);
      await new Promise((r) => setTimeout(r, 800));
    }

    // GitHub-specific: dismiss promotional banners and wait for repo content
    if (url.includes("github.com")) {
      await dismissGitHubBanners(page);
    }

    // Small delay to let any animations finish
    await new Promise((r) => setTimeout(r, 500));

    // Take thumbnail screenshot
    const thumbnailPath = join(THUMBNAILS_DIR, `${id}.png`);
    await page.screenshot({
      path: thumbnailPath,
      type: "png",
    });

    // Extract and download images only if enabled
    let savedImages: string[] = [];
    if (CAPTURE_IMAGES) {
      const imageUrls = await extractImageUrls(page);

      for (let i = 0; i < imageUrls.length; i++) {
        const imageUrl = imageUrls[i];
        const imagePath = join(IMAGES_DIR, id, `${i}`);

        const success = await downloadImage(imageUrl, imagePath);
        if (success) {
          const ext = getImageExtension(imageUrl);
          savedImages.push(join(IMAGES_DIR, id, `${i}${ext}`));
        }
      }
    }

    // Get rendered HTML
    const html = await page.content();

    return {
      thumbnail: thumbnailPath,
      images: savedImages,
      html,
    };
  } finally {
    await page.close();
  }
}

/**
 * Close the browser instance (call on shutdown)
 */
export async function closeBrowser(): Promise<void> {
  if (browserInstance) {
    await browserInstance.close();
    browserInstance = null;
  }
}
