# mymind

Personal second-brain tool with semantic search. Save bookmarks, notes, images — search by meaning, retrieve later.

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
│  OpenAI Embeddings  │◀────┤                  │
└─────────────────────┘     └──────────────────┘
```

<img width="1216" height="1090" alt="image" src="https://github.com/user-attachments/assets/f36d9d37-f78b-453b-b0f6-73a11e9713d8" />


## Setup

### 1. Clone and Install

```bash
git clone <repo>
cd mymind
bun install
```

### 2. API Keys

Create a `.env.local` file:

```bash
# Required - OpenAI API key for embeddings
# Get one at: https://platform.openai.com/api-keys
OPENAI_API_KEY=sk-...

# Required - Anthropic API key for chat & summarization
# Get one at: https://console.anthropic.com/settings/keys
ANTHROPIC_API_KEY=sk-ant-...

# Optional - Port for dev server (defaults to 3000)
PORT=3000
```

### 3. Run

```bash
bun dev
# Opens http://localhost:3000
```

## Usage

### Web UI

The web UI provides:

- Semantic search across all items
- Browse recent saves
- Filter by tags and type (bookmarks, notes, images)
- Preview content and screenshots

### CLI

```bash
# Save a bookmark
bun cli/mymind.ts save_bookmark '{"url":"https://example.com","tags":["dev"]}'

# Save a note
bun cli/mymind.ts save_note '{"content":"Remember this idea","tags":["thoughts"]}'

# Search
bun cli/mymind.ts search '{"query":"how to build APIs"}'

# List items
bun cli/mymind.ts list_items '{"limit":10,"tag":"dev"}'
bun cli/mymind.ts list_items '{"type":"note"}'

# Add tags
bun cli/mymind.ts add_tags '{"url":"https://example.com","tags":["important"]}'

# Delete
bun cli/mymind.ts delete_item '{"url":"https://example.com"}'
```

### With Claude Code

The killer feature: use Claude as your interface to save and search.

```bash
# One-liner to save
claude --system-prompt "$(cat cli/system-prompt.md)" "Save https://example.com/article"

# Search your mind
claude --system-prompt "$(cat cli/system-prompt.md)" "Find articles about TypeScript patterns"

# Interactive mode
claude --system-prompt "$(cat cli/system-prompt.md)"
```

### Script Kit

Global `cmd+shift+s` shortcut to save anything using [Script Kit](https://scriptkit.com):

[![Install save-bookmark](https://img.shields.io/badge/Script%20Kit-Install-blue?logo=data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjQiIGhlaWdodD0iMjQiIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cGF0aCBkPSJNMTIgMkM2LjQ3NzE1IDIgMiA2LjQ3NzE1IDIgMTJDMiAxNy41MjI4IDYuNDc3MTUgMjIgMTIgMjJDMTcuNTIyOCAyMiAyMiAxNy41MjI4IDIyIDEyQzIyIDYuNDc3MTUgMTcuNTIyOCAyIDEyIDJaIiBmaWxsPSIjZmZmIi8+PC9zdmc+)](https://scriptkit.com/api/new?name=save-bookmark&url=https://gist.githubusercontent.com/vojtaholik/48482d57fc5fdf3489189c56bb9d20e9/raw/6714e019a6894cd02be6581e2161b082c36cbf1d/save-bookmark.ts)

- **Browser focused** — bookmark current tab (Chrome, Arc, Safari, Brave, Edge)
- **Finder focused** — save selected image files with AI description
- **Clipboard URL** — bookmark a copied link
- **Clipboard image** — save screenshots with AI description
- **Clipboard text** — save as a note

## Skills

| Skill           | Description                                     |
| --------------- | ----------------------------------------------- |
| `save_bookmark` | Save URL with auto-scraped metadata + embedding |
| `save_note`     | Save a text note with embedding                 |
| `save_image`    | Save an image with optional description         |
| `search`        | Semantic search across all items                |
| `list_items`    | List recent/filtered items by type or tag       |
| `add_tags`      | Tag an item                                     |
| `delete_item`   | Remove an item                                  |

## How it Works

1. **Save**: When you save a URL, the scraper extracts title, description, and main content using Mozilla's Readability
2. **Embed**: Content is embedded using OpenAI's `text-embedding-3-small` (1536 dimensions)
3. **Store**: Everything goes into a local pglite database with pgvector for vector similarity
4. **Search**: Queries are embedded and matched against stored content using cosine similarity

## Tech Stack

- **Runtime**: Bun
- **Framework**: Next.js 16 (App Router)
- **Database**: pglite + pgvector (local, zero config)
- **ORM**: Drizzle
- **Embeddings**: OpenAI `text-embedding-3-small`
- **Scraping**: Mozilla Readability + linkedom + Puppeteer (screenshots)
- **Validation**: Zod
- **Styling**: Tailwind CSS 4

## Environment Variables

| Variable            | Required | Description                               |
| ------------------- | -------- | ----------------------------------------- |
| `OPENAI_API_KEY`    | Yes      | API key for OpenAI embeddings             |
| `ANTHROPIC_API_KEY` | Yes      | API key for Claude (chat & summarization) |
| `PORT`              | No       | Dev server port (default: 3000)           |
| `MYMIND_API_URL`    | No       | API base URL for CLI (default: localhost) |

## License

MIT
