"use client";

import { useState, useEffect, useCallback } from "react";
import { ItemCard } from "@/components/item-card";
import { SearchInput } from "@/components/search-input";
import { EmptyState } from "@/components/empty-state";
import { Logo } from "@/components/logo";
import { ChatModal } from "@/components/chat-modal";
import { EditItemModal } from "@/components/edit-item-modal";
import { PreviewItemModal } from "@/components/preview-item-modal";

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
    screenshot?: string;
    images?: string[];
    imagePath?: string;
    mediaType?: string;
    notes?: string;
  } | null;
  createdAt: string;
  tags: string[];
  similarity?: number;
}

export default function Home() {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [isSearchMode, setIsSearchMode] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Item | null>(null);
  const [previewingItem, setPreviewingItem] = useState<Item | null>(null);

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
        // Close preview if the deleted item was being previewed
        if (previewingItem?.id === itemId) {
          setPreviewingItem(null);
        }
      }
    } catch (error) {
      console.error("Failed to delete item:", error);
    }
  };

  const handleEdit = (item: Item) => {
    setEditingItem(item);
  };

  const handlePreview = (item: Item) => {
    setPreviewingItem(item);
  };

  const handleSaveEdit = (updatedItem: Item) => {
    setItems((prev) =>
      prev.map((item) => (item.id === updatedItem.id ? updatedItem : item))
    );
    // Update previewing item if it was the one being edited
    if (previewingItem?.id === updatedItem.id) {
      setPreviewingItem(updatedItem);
    }
  };

  // Transition from preview to edit
  const handleEditFromPreview = () => {
    if (previewingItem) {
      setEditingItem(previewingItem);
      setPreviewingItem(null);
    }
  };

  // Delete from preview
  const handleDeleteFromPreview = () => {
    if (previewingItem) {
      handleDelete(previewingItem.id);
      setPreviewingItem(null);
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
              {items.length} {isSearchMode ? "found" : "saved"}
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
        ) : items.length === 0 ? (
          <EmptyState isSearch={isSearchMode} query={query} />
        ) : (
          <div className="stagger-children grid gap-4 sm:grid-cols-2 grid-cols-1 lg:grid-cols-3">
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

      {/* Chat button */}
      <button
        onClick={() => setIsChatOpen(true)}
        className="fixed bottom-16 right-6 p-4 bg-accent text-bg-primary rounded-full shadow-lg hover:bg-accent-muted transition-colors z-40"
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

      {/* Chat modal */}
      <ChatModal isOpen={isChatOpen} onClose={() => setIsChatOpen(false)} />

      {/* Preview item modal */}
      {previewingItem && (
        <PreviewItemModal
          item={previewingItem}
          isOpen={!!previewingItem}
          onClose={() => setPreviewingItem(null)}
          onEdit={handleEditFromPreview}
          onDelete={handleDeleteFromPreview}
        />
      )}

      {/* Edit item modal */}
      {editingItem && (
        <EditItemModal
          item={editingItem}
          isOpen={!!editingItem}
          onClose={() => setEditingItem(null)}
          onSave={handleSaveEdit}
        />
      )}
    </div>
  );
}
