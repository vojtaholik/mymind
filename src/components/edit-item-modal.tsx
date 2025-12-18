"use client";

import { useState, useEffect, useCallback, useRef } from "react";

interface ItemMetadata {
  author?: string;
  siteName?: string;
  favicon?: string;
  ogImage?: string;
  screenshot?: string;
  images?: string[];
  imagePath?: string;
  mediaType?: string;
  notes?: string;
}

type ItemType = "bookmark" | "note" | "image";

interface Item {
  id: string;
  type: ItemType;
  url: string;
  title: string | null;
  description: string | null;
  content: string | null;
  metadata: ItemMetadata | null;
  createdAt: string;
  tags: string[];
}

interface EditItemModalProps {
  item: Item;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updatedItem: Item) => void;
}

// Convert local file path to API route
function getImageUrl(localPath: string | undefined): string | null {
  if (!localPath) return null;
  const match = localPath.match(/\/data\/(.+)$/);
  if (match) {
    return `/api/images/${match[1]}`;
  }
  return null;
}

export function EditItemModal({
  item,
  isOpen,
  onClose,
  onSave,
}: EditItemModalProps) {
  const [title, setTitle] = useState(item.title || "");
  const [description, setDescription] = useState(item.description || "");
  const [notes, setNotes] = useState(item.metadata?.notes || "");
  const [tagsInput, setTagsInput] = useState(item.tags.join(", "));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Screenshot state
  const [newScreenshot, setNewScreenshot] = useState<{
    data: string;
    mediaType: string;
    preview: string;
  } | null>(null);
  const [removeScreenshot, setRemoveScreenshot] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const dropZoneRef = useRef<HTMLDivElement>(null);

  // Reset state when item changes
  useEffect(() => {
    setTitle(item.title || "");
    setDescription(item.description || "");
    setNotes(item.metadata?.notes || "");
    setTagsInput(item.tags.join(", "));
    setNewScreenshot(null);
    setRemoveScreenshot(false);
    setError(null);
  }, [item]);

  // Handle escape key
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [isOpen, onClose]);

  // Process file to base64
  const processFile = useCallback(async (file: File) => {
    if (!file.type.startsWith("image/")) {
      setError("Only image files are supported");
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      // Extract base64 data without the data:image/xxx;base64, prefix
      const base64 = dataUrl.split(",")[1];
      setNewScreenshot({
        data: base64,
        mediaType: file.type,
        preview: dataUrl,
      });
      setRemoveScreenshot(false);
      setError(null);
    };
    reader.readAsDataURL(file);
  }, []);

  // Handle paste
  const handlePaste = useCallback(
    (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      for (const item of items) {
        if (item.type.startsWith("image/")) {
          e.preventDefault();
          const file = item.getAsFile();
          if (file) {
            processFile(file);
          }
          return;
        }
      }
    },
    [processFile]
  );

  // Set up paste listener on dropzone
  useEffect(() => {
    const dropZone = dropZoneRef.current;
    if (!dropZone || !isOpen) return;

    dropZone.addEventListener("paste", handlePaste as EventListener);
    return () => {
      dropZone.removeEventListener("paste", handlePaste as EventListener);
    };
  }, [isOpen, handlePaste]);

  // Handle drop
  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);

      const files = e.dataTransfer.files;
      if (files.length > 0) {
        processFile(files[0]);
      }
    },
    [processFile]
  );

  // Handle drag events
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    // Only set dragging to false if we're leaving the drop zone itself
    if (e.currentTarget === e.target) {
      setIsDragging(false);
    }
  }, []);

  // Handle save
  const handleSave = async () => {
    setSaving(true);
    setError(null);

    try {
      const parsedTags = tagsInput
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      const updatePayload: {
        title?: string;
        description?: string;
        notes?: string;
        tags?: string[];
        screenshot?: { data: string; mediaType: string } | null;
      } = {
        title,
        description,
        notes,
        tags: parsedTags,
      };

      // Handle screenshot changes
      if (newScreenshot) {
        updatePayload.screenshot = {
          data: newScreenshot.data,
          mediaType: newScreenshot.mediaType,
        };
      } else if (removeScreenshot) {
        updatePayload.screenshot = null;
      }

      const res = await fetch(`/api/items/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatePayload),
      });

      const data = await res.json();

      if (!data.success) {
        throw new Error(data.error || "Failed to update item");
      }

      onSave(data.item);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  // Current screenshot display
  const currentScreenshot = item.metadata?.screenshot;
  const currentScreenshotUrl = getImageUrl(currentScreenshot);

  // What to show for the screenshot
  const showScreenshot =
    newScreenshot?.preview ||
    (!removeScreenshot && currentScreenshotUrl) ||
    null;

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-bg-primary/90 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl border border-border bg-bg-secondary p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-lg font-medium text-text-primary">Edit Item</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-bg-tertiary hover:text-text-primary"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Error message */}
        {error && (
          <div className="mb-4 rounded-lg bg-red-500/10 px-4 py-2 text-sm text-red-400">
            {error}
          </div>
        )}

        {/* Form */}
        <div className="space-y-4">
          {/* Title */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-text-muted">
              Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-border bg-bg-tertiary px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
              placeholder="Enter title..."
            />
          </div>

          {/* Description */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-text-muted">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="w-full resize-none rounded-lg border border-border bg-bg-tertiary px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
              placeholder="Enter description..."
            />
          </div>

          {/* Notes */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-text-muted">
              Notes
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="w-full resize-none rounded-lg border border-border bg-bg-tertiary px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
              placeholder="Personal notes..."
            />
          </div>

          {/* Tags */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-text-muted">
              Tags{" "}
              <span className="font-normal text-text-muted/60">
                (comma separated)
              </span>
            </label>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              className="w-full rounded-lg border border-border bg-bg-tertiary px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
              placeholder="design, inspiration, tutorial..."
            />
          </div>

          {/* Screenshot (only for bookmarks) */}
          {item.type === "bookmark" && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-text-muted">
                Screenshot
              </label>
              <div
                ref={dropZoneRef}
                tabIndex={0}
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onDragEnter={handleDragEnter}
                onDragLeave={handleDragLeave}
                className={`relative cursor-pointer rounded-lg border-2 border-dashed transition-colors focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-bg-secondary ${
                  isDragging
                    ? "border-accent bg-accent/10"
                    : "border-border hover:border-border-active"
                }`}
              >
                {showScreenshot ? (
                  <div className="relative">
                    <img
                      src={showScreenshot}
                      alt="Screenshot preview"
                      className="w-full rounded-lg object-cover"
                      style={{ maxHeight: "200px" }}
                    />
                    <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-bg-primary/60 opacity-0 transition-opacity hover:opacity-100">
                      <span className="text-sm text-text-secondary">
                        Drop or paste to replace
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (newScreenshot) {
                          setNewScreenshot(null);
                        } else {
                          setRemoveScreenshot(true);
                        }
                      }}
                      className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-lg bg-bg-primary/80 text-text-muted transition-colors hover:bg-red-500/20 hover:text-red-400"
                      title="Remove screenshot"
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <line x1="18" y1="6" x2="6" y2="18" />
                        <line x1="6" y1="6" x2="18" y2="18" />
                      </svg>
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-8 text-center">
                    <svg
                      width="32"
                      height="32"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      className="mb-2 text-text-muted"
                    >
                      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                      <circle cx="8.5" cy="8.5" r="1.5" />
                      <polyline points="21 15 16 10 5 21" />
                    </svg>
                    <p className="text-sm text-text-muted">
                      Drop image or{" "}
                      <span className="text-accent">paste (⌘V)</span>
                    </p>
                    <p className="mt-1 text-xs text-text-muted/60">
                      Click to focus, then paste
                    </p>
                  </div>
                )}
              </div>
              {/* Hidden file input as fallback */}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) processFile(file);
                }}
              />
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg px-4 py-2 text-sm font-medium text-text-muted transition-colors hover:text-text-primary disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-bg-primary transition-colors hover:bg-accent-muted disabled:opacity-50"
          >
            {saving ? (
              <div className="flex items-center gap-2">
                <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
                <span>Saving...</span>
              </div>
            ) : (
              "Save Changes"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
