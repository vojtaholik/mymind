---
name: mymind product roadmap
overview: Strategic product improvements for mymind focusing on knowledge retrieval/resurfacing, item connections, and capture enhancements - transforming it from a save-and-search tool into a living second brain.
todos:
  - id: related-items
    content: Add related items endpoint and UI component using existing embeddings
    status: pending
  - id: access-tracking
    content: Add lastAccessedAt/accessCount columns and update on view
    status: pending
  - id: resurface-section
    content: Build 'From Your Mind' homepage section with On This Day + Forgotten Gems
    status: pending
  - id: bidir-links
    content: Implement bi-directional links with item_links table and parsing
    status: pending
  - id: tag-hierarchy
    content: Add parentId to tags for nested tag structure
    status: pending
  - id: collections
    content: Create collections system for project-based grouping
    status: pending
  - id: browser-ext
    content: Build Chrome extension for one-click page save
    status: pending
  - id: highlight-capture
    content: Add highlight/selection saving from web pages
    status: pending
  - id: pdf-support
    content: Implement PDF capture with text extraction and embedding
    status: pending
---

# mymind Product Improvement Roadmap

## Priority 1: Knowledge Retrieval & Resurfacing

The core problem: you save content but it disappears into the void unless you actively search. Passive discovery is the unlock.

### 1.1 Related Items (Quick Win)

Surface similar items when viewing any item using your existing embeddings.

**Implementation:**

- Add `GET /api/items/[id]/related` endpoint
- Query: `SELECT * FROM items WHERE embedding IS NOT NULL AND id != $1 ORDER BY embedding <=> (SELECT embedding FROM items WHERE id = $1) LIMIT 5`
- Display in ItemCard expanded view or detail modal

**Schema:** No changes needed - leverage existing `embedding` column.

### 1.2 Resurfacing Engine

Periodic surfacing of forgotten content.

**Features:**

- "On This Day" - items from same date in previous years
- "Forgotten Gems" - items with high embedding quality, not accessed in 6+ months
- "Related to Recent" - items similar to your last 5 saves

**Implementation:**

- Add `lastAccessedAt` column to items schema
- Background job (cron or on-demand) that computes "resurface candidates"
- New UI section on home: "From Your Mind" carousel
```typescript
// New schema addition
lastAccessedAt: timestamp("last_accessed_at"),
accessCount: integer("access_count").default(0),
```


### 1.3 Serendipity Mode

"Surprise Me" button - random discovery weighted by time decay and access frequency.

---

## Priority 2: Connections & Structure

Items are isolated. Making them relate transforms the tool.

### 2.1 Bi-directional Links

Reference items from notes, see what references what.

**Implementation:**

- Parse note content for `[[item-title]] `or `@item-id` syntax
- New junction table: `item_links(source_id, target_id, context)`
- Display "Linked from" section on item detail
```typescript
// New table
export const itemLinks = pgTable("item_links", {
  sourceId: uuid("source_id").notNull().references(() => items.id),
  targetId: uuid("target_id").notNull().references(() => items.id),
  context: text("context"), // The surrounding text where link was made
  createdAt: timestamp("created_at").defaultNow(),
});
```


### 2.2 Tag Hierarchy

Enable nested tags: `design/ui/buttons`

**Implementation:**

- Add `parentId` to tags table
- Update tag display to show hierarchy
- Tag picker becomes a tree
```typescript
// Schema change
parentId: uuid("parent_id").references(() => tags.id),
```


### 2.3 Collections (Spaces)

Project-based groupings that transcend tags.

**Implementation:**

- New `collections` table with `name`, `description`, `color`
- Junction table `item_collections`
- UI: Sidebar with collection list, filter by collection

### 2.4 Knowledge Graph View (Stretch)

D3.js force-directed graph visualization.

- Nodes = items
- Edges = embedding similarity above threshold + explicit links
- Cluster by tag or collection

---

## Priority 3: Capture Enhancements

Reduce friction to zero. Capture should be invisible.

### 3.1 Browser Extension (High Impact)

Chrome/Firefox extension for one-click save.

**Features:**

- Toolbar button → save current page
- Right-click context menu → save link / save selection as note
- Highlight text → save as note with source
- Keyboard shortcut (Cmd+Shift+S)

**Implementation:**

- Manifest V3 extension
- Calls existing `/api/items` endpoint
- Auth: localhost-only or simple token

**File structure:**

```
browser-extension/
  manifest.json
  background.js
  content.js
  popup.html
  popup.js
```

### 3.2 Highlight Capture

Save specific passages from web pages.

**Implementation:**

- Extend bookmark schema: `highlights: { text: string, position?: string }[]`
- Browser extension captures selection + page URL
- New item type or metadata field
```typescript
// Metadata extension
highlights?: Array<{
  text: string;
  selector?: string; // CSS selector for re-highlighting
  createdAt: string;
}>;
```


### 3.3 PDF Support

Capture and index PDF documents.

**Implementation:**

- Use `pdf-parse` or `pdfjs-dist` for text extraction
- Store PDF in `data/pdfs/` (like screenshots)
- Create item with extracted text for embedding

### 3.4 Quick Capture Improvements (Script Kit)

Enhance existing [save-bookmark.ts](file:///Users/vojta/.kenv/scripts/save-bookmark.ts):

- Add "highlight mode" - if text is selected, save as note with source URL
- Queue mode - save multiple URLs in sequence
- Voice memo capture with Whisper transcription

---

## Implementation Sequence

### Phase 1: Foundation (Week 1-2)

1. Add `lastAccessedAt`, `accessCount` to schema
2. Related Items endpoint + UI
3. "From Your Mind" section on homepage

### Phase 2: Connections (Week 3-4)

1. Bi-directional links (schema + parsing + UI)
2. Tag hierarchy
3. Collections

### Phase 3: Capture (Week 5-6)

1. Browser extension MVP (save current page)
2. Highlight capture
3. PDF support

### Phase 4: Polish (Week 7-8)

1. Knowledge graph visualization
2. Keyboard shortcuts throughout
3. Mobile PWA optimizations

---

## Technical Considerations

**Embedding Reuse:** All new features should leverage existing embeddings. Don't re-embed unnecessarily.

**Performance:** Related items query could be slow at scale. Consider:

- Precomputing top-N similar items in background
- Using approximate nearest neighbor (already using HNSW index)

**Local-First:** Keep the pglite local-first architecture. Cloud sync can come later.

**Skill System:** New features should integrate with existing skill architecture for chat interface consistency.