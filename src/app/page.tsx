"use client";

import { useState, useEffect, useCallback } from "react";
import { ItemCard } from "@/components/item-card";
import { LoadingCard, type PendingItem } from "@/components/loading-card";
import { SearchInput } from "@/components/search-input";
import { EmptyState } from "@/components/empty-state";
import { Logo } from "@/components/logo";
import { ChatModal } from "@/components/chat-modal";
import { ItemModal } from "@/components/item-modal";
import { TagPolisherModal } from "@/components/tag-polisher-modal";

type ItemType = "bookmark" | "note" | "image";

interface Item {
  id: string;
  type: ItemType;
  url: string;
  title: string | null;
  description: string | null;
  content: string | null;
  metadata: {
    author?: string;
    siteName?: string;
    favicon?: string;
    ogImage?: string;
    thumbnail?: string;
    images?: string[];
    imagePath?: string;
    mediaType?: string;
    notes?: string;
  } | null;
  createdAt: string;
  tags: string[];
  similarity?: number;
}

// API response type for pending items
interface ApiPendingItem {
  id: string;
  type: "bookmark" | "note" | "image";
  url?: string;
  title?: string;
  startedAt: string;
}

export default function Home() {
  const [items, setItems] = useState<Item[]>([]);
  const [pendingItems, setPendingItems] = useState<PendingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [isSearchMode, setIsSearchMode] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<Item | null>(null);
  const [selectedItemMode, setSelectedItemMode] = useState<"view" | "edit">(
    "view"
  );
  const [isTagPolisherOpen, setIsTagPolisherOpen] = useState(false);

  // Keyboard shortcut for chat (Cmd+K)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setIsChatOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Load recent items on mount
  useEffect(() => {
    fetchRecentItems();
  }, []);

  // Poll for changes when not searching
  useEffect(() => {
    if (isSearchMode || searching) return;

    const interval = setInterval(() => {
      fetchRecentItems(false);
    }, 3000);

    return () => clearInterval(interval);
  }, [isSearchMode, searching]);

  const fetchRecentItems = async (showLoading = true) => {
    if (showLoading) setLoading(true);
    try {
      const res = await fetch("/api/items?limit=20", { cache: "no-store" });
      const data = await res.json();
      if (data.success) {
        setItems(data.items);
        setIsSearchMode(false);
        
        // Update pending items from API response
        if (data.pending) {
          setPendingItems(
            data.pending.map((p: ApiPendingItem) => ({
              id: p.id,
              type: p.type,
              url: p.url,
              title: p.title,
            }))
          );
        } else {
          setPendingItems([]);
        }
      }
    } catch (error) {
      console.error("Failed to fetch items:", error);
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  const handleSearch = useCallback(async (searchQuery: string) => {
    if (!searchQuery.trim()) {
      fetchRecentItems();
      return;
    }

    setSearching(true);
    setIsSearchMode(true);
    try {
      const res = await fetch(
        `/api/search?q=${encodeURIComponent(searchQuery)}&limit=20`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (data.success) {
        setItems(data.results);
      }
    } catch (error) {
      console.error("Search failed:", error);
    } finally {
      setSearching(false);
    }
  }, []);

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      if (query) {
        handleSearch(query);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query, handleSearch]);

  const handleClear = () => {
    setQuery("");
    fetchRecentItems();
  };

  const handleDelete = async (itemId: string) => {
    try {
      const res = await fetch("/api/items", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId }),
      });
      const data = await res.json();
      if (data.success) {
        setItems((prev) => prev.filter((item) => item.id !== itemId));
        // Close modal if the deleted item was selected
        if (selectedItem?.id === itemId) {
          setSelectedItem(null);
        }
      }
    } catch (error) {
      console.error("Failed to delete item:", error);
    }
  };

  const handleEdit = (item: Item) => {
    setSelectedItem(item);
    setSelectedItemMode("edit");
  };

  const handlePreview = (item: Item) => {
    setSelectedItem(item);
    setSelectedItemMode("view");
  };

  const handleSaveEdit = (updatedItem: Item) => {
    setItems((prev) =>
      prev.map((item) => (item.id === updatedItem.id ? updatedItem : item))
    );
  };

  const handleDeleteFromModal = () => {
    if (selectedItem) {
      handleDelete(selectedItem.id);
      setSelectedItem(null);
    }
  };

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-border bg-bg-primary/80 backdrop-blur-xl">
        <div className="mx-auto max-w-6xl px-6 py-4">
          <div className="flex items-center justify-between gap-6">
            <Logo />
            <div className="flex-1 max-w-xl">
              <SearchInput
                value={query}
                onChange={setQuery}
                onClear={handleClear}
                loading={searching}
              />
            </div>
            <div className="text-text-muted text-sm">
              {isSearchMode
                ? `${items.length} found`
                : pendingItems.length > 0
                ? `${pendingItems.length} saving · ${items.length} saved`
                : `${items.length} saved`}
            </div>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="mx-auto max-w-6xl px-6 py-8">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          </div>
        ) : items.length === 0 && pendingItems.length === 0 ? (
          <EmptyState isSearch={isSearchMode} query={query} />
        ) : (
          <div className="stagger-children grid gap-4 sm:grid-cols-2 grid-cols-1 lg:grid-cols-3">
            {/* Show pending items first (loading cards) */}
            {pendingItems.map((item) => (
              <LoadingCard key={`pending-${item.id}`} item={item} />
            ))}
            {/* Then show saved items */}
            {items.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                showSimilarity={isSearchMode}
                onDelete={handleDelete}
                onEdit={handleEdit}
                onPreview={handlePreview}
              />
            ))}
          </div>
        )}
      </main>

      {/* Footer hint */}
      <footer className="fixed bottom-0 left-0 right-0 border-t border-border bg-bg-primary/80 backdrop-blur-xl">
        <div className="mx-auto max-w-4xl px-6 py-3">
          <p className="text-center text-xs text-text-muted">
            Press{" "}
            <kbd className="px-1.5 py-0.5 bg-bg-tertiary border border-border rounded text-text-secondary">
              ⌘K
            </kbd>{" "}
            to chat with your mind
          </p>
        </div>
      </footer>

      {/* Action buttons */}
      <div className="fixed bottom-16 right-6 flex flex-col gap-3 z-40">
        {/* Tag Polisher button */}
        <button
          onClick={() => setIsTagPolisherOpen(true)}
          className="p-3 bg-bg-secondary text-text-secondary border border-border rounded-full shadow-lg hover:bg-bg-tertiary hover:text-accent hover:border-accent/30 transition-colors"
          title="Polish Tags"
        >
          <svg
            className="w-5 h-5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456z"
            />
          </svg>
        </button>

        {/* Chat button */}
        <button
          onClick={() => setIsChatOpen(true)}
          className="p-4 bg-accent text-bg-primary rounded-full shadow-lg hover:bg-accent-muted transition-colors"
          title="Chat (⌘K)"
        >
          <svg
            className="w-6 h-6"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
            />
          </svg>
        </button>
      </div>

      {/* Chat modal */}
      <ChatModal isOpen={isChatOpen} onClose={() => setIsChatOpen(false)} />

      {/* Tag Polisher modal */}
      <TagPolisherModal
        isOpen={isTagPolisherOpen}
        onClose={() => setIsTagPolisherOpen(false)}
        onComplete={() => fetchRecentItems()}
      />

      {/* Item modal (view + edit) */}
      {selectedItem && (
        <ItemModal
          item={selectedItem}
          isOpen={!!selectedItem}
          onClose={() => setSelectedItem(null)}
          onSave={handleSaveEdit}
          onDelete={handleDeleteFromModal}
          initialMode={selectedItemMode}
        />
      )}
    </div>
  );
}
