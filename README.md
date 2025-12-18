# mymind

Personal second-brain tool with semantic search. Save links, search by meaning, retrieve later.

## Architecture

```
┌─────────────────────┐     ┌──────────────────┐
│   Claude Code CLI   │────▶│     Skills       │
└─────────────────────┘     └────────┬─────────┘
                                     │
┌─────────────────────┐              │
│    Next.js Web UI   │────▶┌────────▼─────────┐
└─────────────────────┘     │                  │
                            │  pglite+pgvector │
┌─────────────────────┐     │   (local db)     │
│   Voyage Embeddings │◀────┤                  │
└─────────────────────┘     └──────────────────┘
```

## Setup

```bash
# Install dependencies
bun install

# Set your Voyage API key (get one at voyageai.com)
export VOYAGE_API_KEY="your-key-here"

# Run the web UI
bun dev
```

## Usage

### With Claude Code

The killer feature: use Claude as your interface to save and search bookmarks.

```bash
# One-liner to save a bookmark
claude --system-prompt "$(cat cli/system-prompt.md)" "Save https://example.com/article"

# Search your mind
claude --system-prompt "$(cat cli/system-prompt.md)" "Find articles about TypeScript patterns"

# Interactive mode
claude --system-prompt "$(cat cli/system-prompt.md)"
```

### Direct CLI

```bash
# Save a bookmark
bun cli/mymind.ts save_bookmark '{"url":"https://example.com","tags":["dev"]}'

# Search
bun cli/mymind.ts search '{"query":"how to build APIs"}'

# List bookmarks
bun cli/mymind.ts list_bookmarks '{"limit":10,"tag":"dev"}'

# Add tags
bun cli/mymind.ts add_tags '{"url":"https://example.com","tags":["important"]}'

# Delete
bun cli/mymind.ts delete_bookmark '{"url":"https://example.com"}'
```

### Web UI

```bash
bun dev
# Open http://localhost:3000
```

The web UI provides:

- Semantic search across all bookmarks
- Browse recent saves
- Filter by tags
- Preview content

## Skills

| Skill             | Description                                     |
| ----------------- | ----------------------------------------------- |
| `save_bookmark`   | Save URL with auto-scraped metadata + embedding |
| `search`          | Semantic search across bookmarks                |
| `list_bookmarks`  | List recent/filtered bookmarks                  |
| `add_tags`        | Tag a bookmark                                  |
| `delete_bookmark` | Remove a bookmark                               |

## How it Works

1. **Save**: When you save a URL, the scraper extracts title, description, and main content using Mozilla's Readability
2. **Embed**: The content is embedded using Voyage-3 (1024 dimensions) for semantic search
3. **Store**: Everything goes into a local pglite database with pgvector for vector similarity
4. **Search**: Queries are embedded and matched against stored content using cosine similarity

## Tech Stack

- **Runtime**: Bun
- **Framework**: Next.js 16 (App Router)
- **Database**: pglite + pgvector (local, zero config)
- **ORM**: Drizzle
- **Embeddings**: Voyage-3 via Anthropic
- **Scraping**: Mozilla Readability + linkedom
- **Validation**: Zod
- **Styling**: Tailwind CSS 4

## Environment Variables

| Variable         | Required | Description                   |
| ---------------- | -------- | ----------------------------- |
| `VOYAGE_API_KEY` | Yes      | API key for Voyage embeddings |

## License

MIT
