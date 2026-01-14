# AI-Powered Capture (Chromancer-Inspired)

An intelligent web scraping system inspired by [chromancer](https://github.com/johnlindquist/chromancer) that uses Claude AI to automatically handle modals, cookie banners, and popups.

## Overview

While chromancer is a CLI tool built on Playwright, we've created a **library-based alternative** using your existing Puppeteer setup + Claude AI. This gives you chromancer-like intelligence without adding new dependencies.

## Features

- 🤖 **AI-Powered Modal Dismissal** - Claude analyzes the page and intelligently closes popups
- 🍪 **Smart Cookie Banner Handling** - Automatically detects and dismisses cookie consents
- 📧 **Newsletter Popup Removal** - Identifies and closes subscription modals
- 🎯 **Context-Aware Actions** - AI adapts to different page structures
- 📸 **Clean Screenshots** - Captures pages after removing intrusive elements

## How It Works

1. **Page Analysis**: Captures page context (modals, overlays, banners)
2. **AI Decision**: Claude generates safe JavaScript actions to clean the page
3. **Action Execution**: Executes AI-recommended actions (remove modals, hide overlays)
4. **Screenshot**: Takes a clean thumbnail after cleanup

## Usage

### Basic Example

```typescript
import { captureUrlWithAI } from './lib/capture-ai';

// Capture with AI assistance
const result = await captureUrlWithAI('https://example.com');

console.log('Thumbnail saved:', result.thumbnail);
console.log('AI actions taken:', result.aiActions);
```

### Through Scraper API

```typescript
import { scrapeUrl } from './lib/scraper';

// Enable AI capture with a flag
const scraped = await scrapeUrl('https://example.com', {
  capture: true,
  aiCapture: true  // 🎯 Enable AI-powered capture
});

console.log('Title:', scraped.title);
console.log('Thumbnail:', scraped.thumbnail);
```

### In save_bookmark Skill

```typescript
import { scrapeUrl } from '@/lib/scraper';

// Scrape with AI for complex sites
const scraped = await scrapeUrl(url, {
  capture: true,
  aiCapture: true,
  bookmarkId: id,
});
```

## Configuration

### Environment Variables

```bash
# Required for AI-powered capture
ANTHROPIC_API_KEY=sk-ant-...
```

The system gracefully falls back to standard Puppeteer capture if the API key is missing.

### When to Use AI Capture

Use `aiCapture: true` for:
- ✅ News sites with cookie banners
- ✅ Blogs with newsletter popups
- ✅ E-commerce sites with promotional modals
- ✅ Any site with intrusive overlays

Use standard capture for:
- ❌ Simple static pages
- ❌ APIs or data endpoints
- ❌ When speed is critical (AI adds ~1-2s)
- ❌ GitHub repos (handled specially)

## Comparison: AI Capture vs Standard Capture

| Feature | Standard Capture | AI Capture |
|---------|-----------------|------------|
| Speed | Fast (~2-3s) | Moderate (~4-5s) |
| Modal Handling | Hardcoded selectors | AI-adaptive |
| Cookie Banners | Common patterns only | Intelligent detection |
| Newsletter Popups | Basic dismissal | Context-aware |
| Page Types | Best for simple pages | Best for complex sites |
| API Key Required | No | Yes (ANTHROPIC_API_KEY) |

## Architecture

```
┌─────────────────┐
│   scrapeUrl()   │
└────────┬────────┘
         │
         ├──[aiCapture=true]──▶ captureUrlWithAI()
         │                      ├─▶ Puppeteer (navigation)
         │                      ├─▶ getPageContext()
         │                      ├─▶ Claude AI (analyze & generate actions)
         │                      ├─▶ executeAIActions()
         │                      └─▶ Screenshot
         │
         └──[aiCapture=false]─▶ captureUrl()
                                └─▶ Puppeteer (standard)
```

## Example: AI Actions

When visiting a typical news site, Claude might generate actions like:

```javascript
[
  "document.querySelector('#cookie-banner')?.remove()",
  "document.querySelector('[role=\"dialog\"]')?.remove()",
  "document.querySelector('.newsletter-popup')?.style.display = 'none'",
  "document.body.style.overflow = ''"
]
```

## Testing

```bash
# Run tests (skipped by default - requires API key)
bun test src/lib/capture-ai.test.ts

# Test with a real URL
bun test src/lib/capture-ai.test.ts --test-name-pattern "should capture"
```

## Implementation Details

### Safety Measures

1. **Null-safe execution**: All generated code uses optional chaining
2. **Error handling**: Failed actions don't break the capture
3. **Timeout protection**: Actions have reasonable delays
4. **No destructive operations**: AI only removes/hides elements

### Token Usage

Each AI capture uses approximately:
- Input: ~200-500 tokens (page context)
- Output: ~100-300 tokens (action list)
- Total cost: ~$0.001-0.003 per capture (at current Claude pricing)

## Roadmap

Potential enhancements:
- [ ] Add learning/caching for common site patterns
- [ ] Support for more complex interactions (scrolling, clicking sequences)
- [ ] YAML workflow definitions (like chromancer)
- [ ] Interactive REPL mode for debugging captures
- [ ] Playwright backend option (closer to chromancer)

## Related

- **chromancer**: Original inspiration - [github.com/johnlindquist/chromancer](https://github.com/johnlindquist/chromancer)
- **capture.ts**: Standard Puppeteer capture implementation
- **scraper.ts**: Main scraping interface

## License

MIT
