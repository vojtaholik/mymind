import {
  pgTable,
  text,
  timestamp,
  uuid,
  jsonb,
  index,
  vector,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

// Item types
export type ItemType = "bookmark" | "note" | "image";

// Items table - core entity (bookmarks, notes, etc.)
export const items = pgTable(
  "items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    type: text("type").$type<ItemType>().notNull().default("bookmark"),
    url: text("url").notNull().unique(), // For notes, synthetic URL like note://xxx
    title: text("title"),
    description: text("description"),
    content: text("content"), // cleaned/extracted content
    embedding: vector("embedding", { dimensions: 1536 }), // text-embedding-3-small (OpenAI)
    metadata: jsonb("metadata").$type<ItemMetadata>(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("items_embedding_idx").using(
      "hnsw",
      table.embedding.op("vector_cosine_ops")
    ),
    index("items_url_idx").on(table.url),
    index("items_type_idx").on(table.type),
    index("items_created_at_idx").on(table.createdAt),
  ]
);

// Tags table
export const tags = pgTable(
  "tags",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull().unique(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("tags_name_idx").on(table.name)]
);

// Junction table for many-to-many item <-> tags
export const itemTags = pgTable(
  "item_tags",
  {
    itemId: uuid("item_id")
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
    tagId: uuid("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (table) => [
    index("item_tags_item_idx").on(table.itemId),
    index("item_tags_tag_idx").on(table.tagId),
  ]
);

// Relations
export const itemsRelations = relations(items, ({ many }) => ({
  itemTags: many(itemTags),
}));

export const tagsRelations = relations(tags, ({ many }) => ({
  itemTags: many(itemTags),
}));

export const itemTagsRelations = relations(itemTags, ({ one }) => ({
  item: one(items, {
    fields: [itemTags.itemId],
    references: [items.id],
  }),
  tag: one(tags, {
    fields: [itemTags.tagId],
    references: [tags.id],
  }),
}));

// Types
export interface ItemMetadata {
  // Bookmark-specific
  author?: string;
  siteName?: string;
  publishedAt?: string;
  ogImage?: string;
  favicon?: string;
  lang?: string;
  // Visual capture
  screenshot?: string;
  images?: string[];
  // Image-specific
  imagePath?: string;
  mediaType?: string;
  // User additions
  notes?: string;
  [key: string]: unknown;
}

export type Item = typeof items.$inferSelect;
export type NewItem = typeof items.$inferInsert;
export type Tag = typeof tags.$inferSelect;
export type NewTag = typeof tags.$inferInsert;
