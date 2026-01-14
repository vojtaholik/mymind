import Anthropic from "@anthropic-ai/sdk";
import puppeteer, { type Browser, type Page } from "puppeteer";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { hashUrl } from "./capture";

// Data directory paths
const DATA_DIR = join(process.cwd(), "data");
const THUMBNAILS_DIR = join(DATA_DIR, "thumbnails");
const IMAGES_DIR = join(DATA_DIR, "images");

// Viewport config
const VIEWPORT = { width: 1280, height: 800 };

// Feature flags
const AI_ENABLED = process.env.ANTHROPIC_API_KEY !== undefined;

// AI-powered capture result
export const AICaptureResultSchema = z.object({
	thumbnail: z.string().nullable(),
	images: z.array(z.string()),
	html: z.string(),
	aiActions: z.array(z.string()).optional(), // Log of AI actions taken
});

export type AICaptureResult = z.infer<typeof AICaptureResultSchema>;

// Initialize Anthropic client
const anthropic = AI_ENABLED
	? new Anthropic({
			apiKey: process.env.ANTHROPIC_API_KEY,
		})
	: null;

// Ensure data directories exist
async function ensureDataDirs(bookmarkId: string): Promise<void> {
	await mkdir(THUMBNAILS_DIR, { recursive: true });
	await mkdir(join(IMAGES_DIR, bookmarkId), { recursive: true });
}

// Browser singleton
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
 * Get page context for AI decision making
 * Extracts visible elements, modals, overlays that might need dismissal
 */
async function getPageContext(page: Page): Promise<string> {
	return page.evaluate(() => {
		const context: string[] = [];

		// Check for visible modals/dialogs
		const modals = document.querySelectorAll(
			'[role="dialog"], [aria-modal="true"], .modal, [class*="modal" i]',
		);
		if (modals.length > 0) {
			context.push(`Found ${modals.length} modal(s) on page`);

			// Get modal content hints
			for (const modal of Array.from(modals).slice(0, 3)) {
				const text = (modal.textContent || "").slice(0, 200).trim();
				if (text) context.push(`Modal text: "${text}"`);
			}
		}

		// Check for cookie banners
		const cookieSelectors = [
			'[class*="cookie" i]',
			'[id*="cookie" i]',
			'[aria-label*="cookie" i]',
		];
		for (const selector of cookieSelectors) {
			const elements = document.querySelectorAll(selector);
			if (elements.length > 0) {
				context.push(`Found cookie banner/consent elements`);
				break;
			}
		}

		// Check for subscription/newsletter popups
		const subscribeSelectors = [
			'[class*="newsletter" i]',
			'[class*="subscribe" i]',
			'[id*="newsletter" i]',
		];
		for (const selector of subscribeSelectors) {
			const elements = document.querySelectorAll(selector);
			if (elements.length > 0) {
				context.push(`Found newsletter/subscription popup`);
				break;
			}
		}

		// Check for overlays blocking content
		const overlays = Array.from(document.querySelectorAll("*")).filter((el) => {
			const style = window.getComputedStyle(el);
			return (
				(style.position === "fixed" || style.position === "absolute") &&
				parseInt(style.zIndex) > 1000 &&
				style.display !== "none" &&
				style.visibility !== "hidden"
			);
		});
		if (overlays.length > 0) {
			context.push(`Found ${overlays.length} high-z-index overlay(s)`);
		}

		// Get page title and meta
		context.push(`Page title: "${document.title}"`);
		const url = window.location.href;
		context.push(`URL: ${url}`);

		return context.join("\n");
	});
}

/**
 * Ask Claude what actions to take to prepare the page for screenshot
 */
async function getAIActions(pageContext: string, url: string): Promise<string[]> {
	if (!anthropic) {
		return []; // No AI available, skip
	}

	const prompt = `You are helping capture a clean screenshot of a webpage for bookmarking.

Current page context:
${pageContext}

Based on this context, provide a JSON array of actions to take. Each action should be a JavaScript code snippet to execute in the browser context.

Available actions:
- Click elements: document.querySelector('selector').click()
- Remove elements: document.querySelector('selector').remove()
- Hide elements: document.querySelector('selector').style.display = 'none'
- Press keyboard: (use page.keyboard.press in the calling code, not here)

Rules:
1. Dismiss any modals, cookie banners, newsletter popups
2. Remove overlays that block content
3. Keep actions minimal and safe
4. Return valid JavaScript that won't throw errors (use optional chaining, null checks)
5. Prioritize user experience - close the most intrusive elements first

Return ONLY a JSON array of strings, each string being a JavaScript code snippet. No explanation.

Example response:
["document.querySelector('#cookie-banner')?.remove()", "document.querySelector('[role=\\"dialog\\"]')?.remove()"]`;

	try {
		const message = await anthropic.messages.create({
			model: "claude-3-5-sonnet-20241022",
			max_tokens: 1024,
			messages: [
				{
					role: "user",
					content: prompt,
				},
			],
		});

		const content = message.content[0];
		if (content.type === "text") {
			// Extract JSON array from response
			const text = content.text.trim();
			// Handle case where AI wraps response in markdown code blocks
			const jsonMatch = text.match(/\[[\s\S]*\]/);
			if (jsonMatch) {
				const actions = JSON.parse(jsonMatch[0]) as string[];
				return Array.isArray(actions) ? actions : [];
			}
		}
	} catch (error) {
		console.error("AI action generation failed:", error);
	}

	return [];
}

/**
 * Execute AI-generated actions on the page
 */
async function executeAIActions(
	page: Page,
	actions: string[],
): Promise<string[]> {
	const executed: string[] = [];

	for (const action of actions) {
		try {
			await page.evaluate((code) => {
				// biome-ignore lint/security/noGlobalEval: AI-generated code execution is intentional
				eval(code);
			}, action);
			executed.push(action);

			// Small delay between actions
			await new Promise((r) => setTimeout(r, 300));
		} catch (error) {
			console.error(`Failed to execute action: ${action}`, error);
		}
	}

	return executed;
}

/**
 * AI-powered capture using Puppeteer + Claude
 *
 * Inspired by chromancer's natural language automation:
 * - Uses Claude to analyze page context
 * - Intelligently dismisses modals, popups, banners
 * - Adapts to different page structures
 */
export async function captureUrlWithAI(
	url: string,
	bookmarkId?: string,
): Promise<AICaptureResult> {
	const id = bookmarkId || hashUrl(url);
	await ensureDataDirs(id);

	const browser = await getBrowser();
	const page = await browser.newPage();
	const aiActions: string[] = [];

	try {
		// Set viewport
		await page.setViewport(VIEWPORT);

		// Navigate and wait for network to settle
		await page.goto(url, {
			waitUntil: "networkidle2",
			timeout: 30000,
		});

		// Wait a bit for any delayed popups/modals
		await new Promise((r) => setTimeout(r, 2000));

		// Get page context for AI analysis
		const pageContext = await getPageContext(page);
		console.log("Page context:", pageContext);

		// Get AI recommendations for page cleanup
		if (AI_ENABLED && pageContext.includes("modal") || pageContext.includes("cookie") || pageContext.includes("newsletter")) {
			console.log("Getting AI recommendations...");
			const actions = await getAIActions(pageContext, url);

			if (actions.length > 0) {
				console.log(`Executing ${actions.length} AI-recommended actions...`);
				const executed = await executeAIActions(page, actions);
				aiActions.push(...executed);
			}
		}

		// Additional delay for animations to complete
		await new Promise((r) => setTimeout(r, 500));

		// Take thumbnail screenshot
		const thumbnailPath = join(THUMBNAILS_DIR, `${id}.png`);
		await page.screenshot({
			path: thumbnailPath,
			type: "png",
			fullPage: false, // Just viewport for thumbnail
		});

		// Get rendered HTML
		const html = await page.content();

		return {
			thumbnail: thumbnailPath,
			images: [], // Image extraction can be added if needed
			html,
			aiActions: aiActions.length > 0 ? aiActions : undefined,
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
