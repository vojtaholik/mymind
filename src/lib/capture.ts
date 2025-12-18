import puppeteer, { type Browser, type Page } from "puppeteer";
import { mkdir, writeFile } from "node:fs/promises";
import { join, extname } from "node:path";
import { createHash } from "node:crypto";
import { z } from "zod";

// Data directory paths
const DATA_DIR = join(process.cwd(), "data");
const SCREENSHOTS_DIR = join(DATA_DIR, "screenshots");
const IMAGES_DIR = join(DATA_DIR, "images");

// Screenshot config
const VIEWPORT = { width: 1280, height: 800 };
const MAX_IMAGES = 10;
const MIN_IMAGE_SIZE = 100; // Skip images smaller than 100px

// Feature flags from env
const CAPTURE_IMAGES = process.env.CAPTURE_IMAGES === "true";

// Capture result schema
export const CaptureResultSchema = z.object({
  screenshot: z.string().nullable(),
  images: z.array(z.string()),
  html: z.string(),
});

export type CaptureResult = z.infer<typeof CaptureResultSchema>;

// Ensure data directories exist
async function ensureDataDirs(bookmarkId: string): Promise<void> {
  await mkdir(SCREENSHOTS_DIR, { recursive: true });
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

// Try to dismiss cookie banners
async function dismissCookieBanners(page: Page): Promise<void> {
  // Common cookie consent button selectors
  const acceptButtonSelectors = [
    // Text-based (case insensitive via xpath)
    'button:has-text("Accept")',
    'button:has-text("Accept all")',
    'button:has-text("Accept All")',
    'button:has-text("Allow all")',
    'button:has-text("Allow All")',
    'button:has-text("I agree")',
    'button:has-text("Agree")',
    'button:has-text("Got it")',
    'button:has-text("OK")',
    'button:has-text("Okay")',
    // Common class/id patterns
    '[id*="accept" i][id*="cookie" i]',
    '[id*="cookie" i][id*="accept" i]',
    '[class*="accept" i][class*="cookie" i]',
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
    '[aria-label*="accept" i][aria-label*="cookie" i]',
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
 * Capture a URL: take screenshot, optionally extract and download images, get HTML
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

    // Try to dismiss cookie banners before screenshot
    await dismissCookieBanners(page);

    // Small delay to let any animations finish
    await new Promise((r) => setTimeout(r, 500));

    // Take screenshot
    const screenshotPath = join(SCREENSHOTS_DIR, `${id}.png`);
    await page.screenshot({
      path: screenshotPath,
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
      screenshot: screenshotPath,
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
