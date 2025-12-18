#!/usr/bin/env bun
/**
 * MyMind CLI - Entry point for Claude Code integration
 *
 * Usage:
 *   bun cli/mymind.ts <skill_name> <json_params>
 *
 * Examples:
 *   bun cli/mymind.ts save_bookmark '{"url":"https://example.com"}'
 *   bun cli/mymind.ts save_note '{"content":"Remember this idea"}'
 *   bun cli/mymind.ts search '{"query":"typescript patterns"}'
 *   bun cli/mymind.ts list_items '{"limit":10}'
 *
 * Or use with Claude Code:
 *   claude --system-prompt "$(cat cli/system-prompt.md)" \
 *     --allowedTools "Bash(bun cli/mymind.ts *)" \
 *     "Save this article: https://example.com"
 */

const API_BASE =
  process.env.MYMIND_API_URL || `http://localhost:${process.env.PORT || 3000}`;

interface ApiResponse {
  success: boolean;
  error?: string;
  message?: string;
  [key: string]: unknown;
}

async function callApi(
  endpoint: string,
  method: "GET" | "POST" | "DELETE",
  params?: Record<string, unknown>
): Promise<ApiResponse> {
  const url = new URL(endpoint, API_BASE);

  if (method === "GET" && params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) {
        url.searchParams.set(key, String(value));
      }
    }
  }

  const response = await fetch(url.toString(), {
    method,
    headers:
      method !== "GET" ? { "Content-Type": "application/json" } : undefined,
    body: method !== "GET" && params ? JSON.stringify(params) : undefined,
  });

  return response.json();
}

// Map skill names to API calls
const skillHandlers: Record<
  string,
  (params: Record<string, unknown>) => Promise<ApiResponse>
> = {
  save_bookmark: (params) => callApi("/api/items", "POST", params),
  save_note: (params) => callApi("/api/notes", "POST", params),
  delete_item: (params) => callApi("/api/items", "DELETE", params),
  list_items: (params) => callApi("/api/items", "GET", params),
  search: (params) => {
    // Map 'query' to 'q' for the search API
    const { query, ...rest } = params;
    return callApi("/api/search", "GET", { q: query, ...rest });
  },
  add_tags: (params) => callApi("/api/items/tags", "POST", params),
};

async function main() {
  const args = process.argv.slice(2);

  // Special commands
  if (args[0] === "--list" || args[0] === "-l") {
    console.log("Available skills:");
    for (const skill of Object.keys(skillHandlers)) {
      console.log(`  - ${skill}`);
    }
    return;
  }

  if (args[0] === "--help" || args[0] === "-h" || args.length === 0) {
    console.log(`
MyMind CLI - Personal Second Brain

Usage:
  bun cli/mymind.ts <skill_name> [json_params]
  bun cli/mymind.ts --list           List available skills
  bun cli/mymind.ts --help           Show this help

Skills:
  save_bookmark    Save a URL with auto-scraped metadata
  save_note        Save a quick note or thought
  search           Semantic search across items
  list_items       List items with optional filtering by type/tag
  add_tags         Add tags to an item
  delete_item      Delete an item (bookmark or note)

Examples:
  bun cli/mymind.ts save_bookmark '{"url":"https://example.com","tags":["dev","tutorial"]}'
  bun cli/mymind.ts save_note '{"content":"Great idea: build a CLI for everything","tags":["ideas"]}'
  bun cli/mymind.ts search '{"query":"how to build APIs"}'
  bun cli/mymind.ts list_items '{"type":"note","limit":5}'
  bun cli/mymind.ts list_items '{"tag":"dev","limit":5}'
  bun cli/mymind.ts add_tags '{"url":"https://example.com","tags":["important"]}'
  bun cli/mymind.ts delete_item '{"url":"https://example.com"}'

Environment Variables:
  MYMIND_API_URL   API base URL (default: http://localhost:3000)
		`);
    return;
  }

  // Parse skill name and params
  const skillName = args[0];
  let params: Record<string, unknown> = {};

  if (args[1]) {
    try {
      params = JSON.parse(args[1]);
    } catch {
      console.error("Error: Invalid JSON parameters");
      console.error("Usage: bun cli/mymind.ts <skill_name> '<json_params>'");
      process.exit(1);
    }
  }

  const handler = skillHandlers[skillName];
  if (!handler) {
    console.error(`Error: Unknown skill "${skillName}"`);
    console.error(`Available skills: ${Object.keys(skillHandlers).join(", ")}`);
    process.exit(1);
  }

  // Execute via API
  console.log(`Executing ${skillName}...`);

  try {
    const result = await handler(params);

    if (result.success) {
      console.log("\n✓ Success");
      if (result.message) {
        console.log(result.message);
      }
      // Print the result without the success/message fields
      const { success, message, ...data } = result;
      console.log(JSON.stringify(data, null, 2));
    } else {
      console.error("\n✗ Error:", result.error);
      process.exit(1);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("\n✗ Error:", message);
    console.error("\nMake sure the MyMind server is running: bun dev");
    process.exit(1);
  }
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
