"use client";

import { useEffect, useCallback, useState, useRef } from "react";

interface ItemMetadata {
  author?: string;
  siteName?: string;
  favicon?: string;
  ogImage?: string;
  thumbnail?: string;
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

interface ItemModalProps {
  item: Item;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updatedItem: Item) => void;
  onDelete: () => void;
  initialMode?: "view" | "edit";
}

// New image to be added (base64 or URL)
interface NewImage {
  id: string; // temp ID for tracking
  type: "base64" | "url";
  data?: string; // base64 data
  mediaType?: string;
  url?: string;
  preview: string; // for display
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

function formatDate(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

// Check if a string looks like a URL
function isImageUrl(str: string): boolean {
  try {
    const url = new URL(str.trim());
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      /\.(jpg|jpeg|png|gif|webp)$/i.test(url.pathname)
    );
  } catch {
    return false;
  }
}

// Generate a simple unique ID
function generateTempId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function ItemModal({
  item,
  isOpen,
  onClose,
  onSave,
  onDelete,
  initialMode = "view",
}: ItemModalProps) {
  const [mode, setMode] = useState<"view" | "edit">(initialMode);
  const [copied, setCopied] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Edit state
  const [title, setTitle] = useState(item.title || "");
  const [description, setDescription] = useState(item.description || "");
  const [url, setUrl] = useState(item.url || "");
  const [notes, setNotes] = useState(item.metadata?.notes || "");
  const [tagsInput, setTagsInput] = useState(item.tags.join(", "));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Thumbnail state (for bookmarks)
  const [newThumbnail, setNewThumbnail] = useState<{
    data: string;
    mediaType: string;
    preview: string;
  } | null>(null);
  const [removeThumbnail, setRemoveThumbnail] = useState(false);
  const [isDraggingThumbnail, setIsDraggingThumbnail] = useState(false);
  const thumbnailDropZoneRef = useRef<HTMLDivElement>(null);

  // Additional images state (for all types)
  const [newImages, setNewImages] = useState<NewImage[]>([]);
  const [imagesToRemove, setImagesToRemove] = useState<string[]>([]);
  const [isDraggingImages, setIsDraggingImages] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [loadingImageUrl, setLoadingImageUrl] = useState(false);
  const imagesDropZoneRef = useRef<HTMLDivElement>(null);

  const isBookmark = item.type === "bookmark";
  const isNote = item.type === "note";
  const isImage = item.type === "image";

  const domain = isBookmark
    ? new URL(item.url).hostname.replace("www.", "")
    : null;

  const thumbnailUrl = getImageUrl(item.metadata?.thumbnail);
  const imagePath = item.metadata?.imagePath;

  // Get existing images that haven't been marked for removal
  const existingImages = (item.metadata?.images || []).filter(
    (img) => !imagesToRemove.includes(img)
  );

  // Reset edit state when item changes
  useEffect(() => {
    setTitle(item.title || "");
    setDescription(item.description || "");
    setUrl(item.url || "");
    setNotes(item.metadata?.notes || "");
    setTagsInput(item.tags.join(", "));
    setNewThumbnail(null);
    setRemoveThumbnail(false);
    setNewImages([]);
    setImagesToRemove([]);
    setImageUrlInput("");
    setError(null);
  }, [item]);

  // Reset mode when modal opens with initialMode
  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
    }
  }, [isOpen, initialMode]);

  // Process file to base64 for thumbnail
  const processThumbnailFile = useCallback(async (file: File) => {
    if (!file.type.startsWith("image/")) {
      setError("Only image files are supported");
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      const base64 = dataUrl.split(",")[1];
      setNewThumbnail({
        data: base64,
        mediaType: file.type,
        preview: dataUrl,
      });
      setRemoveThumbnail(false);
      setError(null);
    };
    reader.readAsDataURL(file);
  }, []);

  // Process file to base64 for additional images
  const processImageFile = useCallback(async (file: File) => {
    if (!file.type.startsWith("image/")) {
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      const base64 = dataUrl.split(",")[1];
      setNewImages((prev) => [
        ...prev,
        {
          id: generateTempId(),
          type: "base64",
          data: base64,
          mediaType: file.type,
          preview: dataUrl,
        },
      ]);
      setError(null);
    };
    reader.readAsDataURL(file);
  }, []);

  // Add image from URL
  const addImageFromUrl = useCallback(async (imageUrl: string) => {
    const trimmedUrl = imageUrl.trim();
    if (!trimmedUrl) return;

    // Check if URL looks like an image
    if (!isImageUrl(trimmedUrl)) {
      setError("URL doesn't appear to be an image (jpg, png, gif, webp)");
      return;
    }

    setLoadingImageUrl(true);
    try {
      // Add as URL type - backend will fetch it
      setNewImages((prev) => [
        ...prev,
        {
          id: generateTempId(),
          type: "url",
          url: trimmedUrl,
          preview: trimmedUrl, // Use URL as preview
        },
      ]);
      setImageUrlInput("");
      setError(null);
    } finally {
      setLoadingImageUrl(false);
    }
  }, []);

  // Handle paste for thumbnail zone
  const handleThumbnailPaste = useCallback(
    (e: ClipboardEvent) => {
      if (mode !== "edit") return;
      const items = e.clipboardData?.items;
      if (!items) return;

      for (const clipItem of items) {
        if (clipItem.type.startsWith("image/")) {
          e.preventDefault();
          const file = clipItem.getAsFile();
          if (file) {
            processThumbnailFile(file);
          }
          return;
        }
      }
    },
    [processThumbnailFile, mode]
  );

  // Handle paste for images zone - supports multiple images
  const handleImagesPaste = useCallback(
    (e: ClipboardEvent) => {
      if (mode !== "edit") return;
      const items = e.clipboardData?.items;
      if (!items) return;

      // Check for image data first
      for (const clipItem of items) {
        if (clipItem.type.startsWith("image/")) {
          e.preventDefault();
          const file = clipItem.getAsFile();
          if (file) {
            processImageFile(file);
          }
          return;
        }
      }

      // Check for text (might be URL)
      for (const clipItem of items) {
        if (clipItem.type === "text/plain") {
          clipItem.getAsString((text) => {
            if (isImageUrl(text)) {
              addImageFromUrl(text);
            }
          });
          return;
        }
      }
    },
    [processImageFile, addImageFromUrl, mode]
  );

  // Set up paste listeners
  useEffect(() => {
    const thumbnailZone = thumbnailDropZoneRef.current;
    const imagesZone = imagesDropZoneRef.current;

    if (!isOpen || mode !== "edit") return;

    if (thumbnailZone) {
      thumbnailZone.addEventListener(
        "paste",
        handleThumbnailPaste as EventListener
      );
    }
    if (imagesZone) {
      imagesZone.addEventListener("paste", handleImagesPaste as EventListener);
    }

    return () => {
      if (thumbnailZone) {
        thumbnailZone.removeEventListener(
          "paste",
          handleThumbnailPaste as EventListener
        );
      }
      if (imagesZone) {
        imagesZone.removeEventListener(
          "paste",
          handleImagesPaste as EventListener
        );
      }
    };
  }, [isOpen, handleThumbnailPaste, handleImagesPaste, mode]);

  // Handle drop for thumbnail
  const handleThumbnailDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDraggingThumbnail(false);

      const files = e.dataTransfer.files;
      if (files.length > 0) {
        processThumbnailFile(files[0]);
      }
    },
    [processThumbnailFile]
  );

  // Handle drop for additional images - supports multiple
  const handleImagesDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDraggingImages(false);

      const files = e.dataTransfer.files;
      for (let i = 0; i < files.length; i++) {
        if (files[i].type.startsWith("image/")) {
          processImageFile(files[i]);
        }
      }
    },
    [processImageFile]
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleThumbnailDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingThumbnail(true);
  }, []);

  const handleThumbnailDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget === e.target) {
      setIsDraggingThumbnail(false);
    }
  }, []);

  const handleImagesDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingImages(true);
  }, []);

  const handleImagesDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget === e.target) {
      setIsDraggingImages(false);
    }
  }, []);

  // Remove a new image (not yet saved)
  const removeNewImage = useCallback((id: string) => {
    setNewImages((prev) => prev.filter((img) => img.id !== id));
  }, []);

  // Mark an existing image for removal
  const markImageForRemoval = useCallback((imagePath: string) => {
    setImagesToRemove((prev) => [...prev, imagePath]);
  }, []);

  // Handle save
  const handleSave = useCallback(async () => {
    setSaving(true);
    setError(null);

    try {
      const parsedTags = tagsInput
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      // Build add images payload
      const addImages = newImages.map((img) => {
        if (img.type === "base64") {
          return {
            type: "base64" as const,
            data: img.data!,
            mediaType: img.mediaType as
              | "image/jpeg"
              | "image/png"
              | "image/gif"
              | "image/webp",
          };
        } else {
          return {
            type: "url" as const,
            url: img.url!,
          };
        }
      });

      const updatePayload: {
        title?: string;
        description?: string;
        url?: string;
        notes?: string;
        tags?: string[];
        thumbnail?: { data: string; mediaType: string } | null;
        addImages?: typeof addImages;
        removeImages?: string[];
      } = {
        title,
        description,
        url,
        notes,
        tags: parsedTags,
      };

      if (newThumbnail) {
        updatePayload.thumbnail = {
          data: newThumbnail.data,
          mediaType: newThumbnail.mediaType,
        };
      } else if (removeThumbnail) {
        updatePayload.thumbnail = null;
      }

      // Add images to add/remove
      if (addImages.length > 0) {
        updatePayload.addImages = addImages;
      }
      if (imagesToRemove.length > 0) {
        updatePayload.removeImages = imagesToRemove;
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
  }, [
    item.id,
    title,
    description,
    url,
    notes,
    tagsInput,
    newThumbnail,
    removeThumbnail,
    newImages,
    imagesToRemove,
    onSave,
    onClose,
  ]);

  // Handle keyboard shortcuts
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (mode === "edit") {
          setMode("view");
        } else {
          onClose();
        }
      } else if (e.key === "e" && !e.metaKey && !e.ctrlKey && mode === "view") {
        e.preventDefault();
        setMode("edit");
      } else if (
        (e.metaKey || e.ctrlKey) &&
        e.key === "Enter" &&
        mode === "edit"
      ) {
        e.preventDefault();
        handleSave();
      }
    },
    [onClose, mode, handleSave]
  );

  useEffect(() => {
    if (!isOpen) return;

    document.addEventListener("keydown", handleKeyDown);
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [isOpen, handleKeyDown]);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(item.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy:", err);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    onDelete();
  };

  // Thumbnail display
  const currentThumbnailUrl = getImageUrl(item.metadata?.thumbnail);
  const showThumbnail =
    newThumbnail?.preview ||
    (!removeThumbnail && currentThumbnailUrl) ||
    null;

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-bg-primary/90 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl max-h-[90vh] overflow-hidden rounded-xl border border-border bg-bg-secondary flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Thumbnail/Image header (view mode only) */}
        {mode === "view" && (thumbnailUrl || imagePath) && (
          <div className="relative w-full shrink-0">
            <img
              src={isImage ? imagePath! : thumbnailUrl!}
              alt={item.title || "Preview"}
              className="w-full max-h-72 object-cover object-top"
            />
            <div className="absolute inset-0 bg-linear-to-t from-bg-secondary via-transparent to-transparent" />
          </div>
        )}

        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-lg bg-bg-primary/80 text-text-muted transition-colors hover:bg-bg-tertiary hover:text-text-primary"
          title="Close (Esc)"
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

        {/* Mode toggle */}
        <div className="absolute left-3 top-3 z-10 flex gap-1 rounded-lg bg-bg-primary/80 p-1">
          <button
            type="button"
            onClick={() => setMode("view")}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
              mode === "view"
                ? "bg-accent text-bg-primary"
                : "text-text-muted hover:text-text-primary"
            }`}
          >
            View
          </button>
          <button
            type="button"
            onClick={() => setMode("edit")}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
              mode === "edit"
                ? "bg-accent text-bg-primary"
                : "text-text-muted hover:text-text-primary"
            }`}
          >
            Edit
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {mode === "view" ? (
            /* VIEW MODE */
            <>
              {/* Type badge and metadata */}
              <div className="flex items-center gap-3 text-xs text-text-muted mb-3 mt-6">
                <span className="rounded-full bg-accent/10 px-2 py-0.5 text-accent font-medium">
                  {item.type}
                </span>
                {domain && (
                  <>
                    <span className="opacity-30">·</span>
                    <div className="flex items-center gap-1.5">
                      {item.metadata?.favicon && (
                        <img
                          src={item.metadata.favicon}
                          alt=""
                          className="h-3.5 w-3.5"
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.display =
                              "none";
                          }}
                        />
                      )}
                      <span>{domain}</span>
                    </div>
                  </>
                )}
                <span className="opacity-30">·</span>
                <span>{formatDate(item.createdAt)}</span>
                {item.metadata?.author && (
                  <>
                    <span className="opacity-30">·</span>
                    <span>by {item.metadata.author}</span>
                  </>
                )}
              </div>

              {/* Title */}
              <h2 className="text-xl font-medium text-text-primary leading-snug mb-4">
                {item.title ||
                  (isNote
                    ? "Untitled note"
                    : isImage
                    ? "Untitled image"
                    : item.url)}
              </h2>

              {/* Description */}
              {item.description && (
                <div className="mb-4">
                  <p className="text-sm text-text-secondary leading-relaxed">
                    {item.description}
                  </p>
                </div>
              )}

              {/* Full content */}
              {item.content && (
                <div className="mb-4">
                  <h3 className="text-xs font-medium text-text-muted mb-2 uppercase tracking-wide">
                    Content
                  </h3>
                  <div className="rounded-lg bg-bg-tertiary p-4 max-h-60 overflow-y-auto">
                    <p className="text-sm text-text-secondary leading-relaxed whitespace-pre-wrap">
                      {item.content}
                    </p>
                  </div>
                </div>
              )}

              {/* Personal notes */}
              {item.metadata?.notes && (
                <div className="mb-4">
                  <h3 className="text-xs font-medium text-text-muted mb-2 uppercase tracking-wide">
                    Your Notes
                  </h3>
                  <div className="rounded-lg border border-accent/20 bg-accent/5 p-4">
                    <p className="text-sm text-text-secondary leading-relaxed whitespace-pre-wrap">
                      {item.metadata.notes}
                    </p>
                  </div>
                </div>
              )}

              {/* Tags */}
              {item.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {item.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-accent/10 px-2.5 py-1 text-xs text-accent"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </>
          ) : (
            /* EDIT MODE */
            <>
              {/* Error message */}
              {error && (
                <div className="mb-4 mt-6 rounded-lg bg-red-500/10 px-4 py-2 text-sm text-red-400">
                  {error}
                </div>
              )}

              <div className="space-y-4 mt-6">
                {/* Thumbnail (only for bookmarks) */}
                {isBookmark && (
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-text-muted">
                      Thumbnail
                    </label>
                    <div
                      ref={thumbnailDropZoneRef}
                      tabIndex={0}
                      onDrop={handleThumbnailDrop}
                      onDragOver={handleDragOver}
                      onDragEnter={handleThumbnailDragEnter}
                      onDragLeave={handleThumbnailDragLeave}
                      className={`relative cursor-pointer rounded-lg border-2 border-dashed transition-colors focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-bg-secondary ${
                        isDraggingThumbnail
                          ? "border-accent bg-accent/10"
                          : "border-border hover:border-border-active"
                      }`}
                    >
                      {showThumbnail ? (
                        <div className="relative">
                          <img
                            src={showThumbnail}
                            alt="Thumbnail preview"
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
                              if (newThumbnail) {
                                setNewThumbnail(null);
                              } else {
                                setRemoveThumbnail(true);
                              }
                            }}
                            className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-lg bg-bg-primary/80 text-text-muted transition-colors hover:bg-red-500/20 hover:text-red-400"
                            title="Remove thumbnail"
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
                            <rect
                              x="3"
                              y="3"
                              width="18"
                              height="18"
                              rx="2"
                              ry="2"
                            />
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
                  </div>
                )}

                {/* Additional Images (all item types) */}
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-text-muted">
                    Additional Images
                  </label>

                  {/* Existing + New images grid */}
                  {(existingImages.length > 0 || newImages.length > 0) && (
                    <div className="mb-3 grid grid-cols-4 gap-2">
                      {/* Existing images */}
                      {existingImages.map((imgPath) => (
                        <div
                          key={imgPath}
                          className="group relative aspect-square overflow-hidden rounded-lg bg-bg-tertiary"
                        >
                          <img
                            src={imgPath}
                            alt="Attached image"
                            className="h-full w-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => markImageForRemoval(imgPath)}
                            className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-md bg-bg-primary/80 text-text-muted opacity-0 transition-opacity group-hover:opacity-100 hover:bg-red-500/20 hover:text-red-400"
                            title="Remove image"
                          >
                            <svg
                              width="12"
                              height="12"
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
                      ))}

                      {/* New images (not yet saved) */}
                      {newImages.map((img) => (
                        <div
                          key={img.id}
                          className="group relative aspect-square overflow-hidden rounded-lg bg-bg-tertiary"
                        >
                          <img
                            src={img.preview}
                            alt="New image"
                            className="h-full w-full object-cover"
                            onError={(e) => {
                              // For URL images that fail to load
                              (e.target as HTMLImageElement).src =
                                "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='100'%3E%3Crect fill='%23333' width='100' height='100'/%3E%3Ctext fill='%23666' x='50' y='50' text-anchor='middle' dy='.3em'%3E?%3C/text%3E%3C/svg%3E";
                            }}
                          />
                          <div className="absolute inset-0 flex items-center justify-center bg-accent/10 opacity-0 group-hover:opacity-0">
                            <span className="rounded bg-accent px-1.5 py-0.5 text-xs text-bg-primary">
                              New
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeNewImage(img.id)}
                            className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-md bg-bg-primary/80 text-text-muted opacity-0 transition-opacity group-hover:opacity-100 hover:bg-red-500/20 hover:text-red-400"
                            title="Remove image"
                          >
                            <svg
                              width="12"
                              height="12"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                            >
                              <line x1="18" y1="6" x2="6" y2="18" />
                              <line x1="6" y1="6" x2="18" y2="18" />
                            </svg>
                          </button>
                          {/* New badge */}
                          <span className="absolute bottom-1 left-1 rounded bg-accent/90 px-1.5 py-0.5 text-[10px] font-medium text-bg-primary">
                            new
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Drop zone for adding images */}
                  <div
                    ref={imagesDropZoneRef}
                    tabIndex={0}
                    onDrop={handleImagesDrop}
                    onDragOver={handleDragOver}
                    onDragEnter={handleImagesDragEnter}
                    onDragLeave={handleImagesDragLeave}
                    className={`relative cursor-pointer rounded-lg border-2 border-dashed transition-colors focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-bg-secondary ${
                      isDraggingImages
                        ? "border-accent bg-accent/10"
                        : "border-border hover:border-border-active"
                    }`}
                  >
                    <div className="flex flex-col items-center justify-center py-6 text-center">
                      <svg
                        width="24"
                        height="24"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        className="mb-2 text-text-muted"
                      >
                        <rect
                          x="3"
                          y="3"
                          width="18"
                          height="18"
                          rx="2"
                          ry="2"
                        />
                        <circle cx="8.5" cy="8.5" r="1.5" />
                        <polyline points="21 15 16 10 5 21" />
                      </svg>
                      <p className="text-sm text-text-muted">
                        Drop images or{" "}
                        <span className="text-accent">paste (⌘V)</span>
                      </p>
                      <p className="mt-1 text-xs text-text-muted/60">
                        Multiple images supported
                      </p>
                    </div>
                  </div>

                  {/* URL input */}
                  <div className="mt-2 flex gap-2">
                    <input
                      type="url"
                      value={imageUrlInput}
                      onChange={(e) => setImageUrlInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addImageFromUrl(imageUrlInput);
                        }
                      }}
                      onPaste={(e) => {
                        const text = e.clipboardData.getData("text");
                        if (isImageUrl(text)) {
                          e.preventDefault();
                          addImageFromUrl(text);
                        }
                      }}
                      className="flex-1 rounded-lg border border-border bg-bg-tertiary px-3 py-1.5 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none font-mono"
                      placeholder="Paste image URL..."
                      disabled={loadingImageUrl}
                    />
                    <button
                      type="button"
                      onClick={() => addImageFromUrl(imageUrlInput)}
                      disabled={!imageUrlInput.trim() || loadingImageUrl}
                      className="rounded-lg border border-border px-3 py-1.5 text-xs text-text-secondary transition-colors hover:border-border-active hover:text-text-primary disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {loadingImageUrl ? (
                        <div className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
                      ) : (
                        "Add"
                      )}
                    </button>
                  </div>
                </div>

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

                {/* URL (only for bookmarks) */}
                {isBookmark && (
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-text-muted">
                      URL
                    </label>
                    <input
                      type="url"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      className="w-full rounded-lg border border-border bg-bg-tertiary px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none font-mono"
                      placeholder="https://..."
                    />
                  </div>
                )}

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
              </div>
            </>
          )}
        </div>

        {/* Action bar */}
        <div className="shrink-0 border-t border-border px-6 py-4 flex items-center justify-between gap-3">
          {mode === "view" ? (
            /* VIEW MODE ACTIONS */
            <>
              <div className="flex items-center gap-2">
                {isBookmark && (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-bg-primary transition-colors hover:bg-accent-muted"
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                      <polyline points="15 3 21 3 21 9" />
                      <line x1="10" x2="21" y1="14" y2="3" />
                    </svg>
                    Visit
                  </a>
                )}

                {(isBookmark || isImage) && (
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-text-secondary transition-colors hover:border-border-active hover:text-text-primary"
                  >
                    {copied ? (
                      <>
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          className="text-success"
                        >
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                        Copied
                      </>
                    ) : (
                      <>
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                        >
                          <rect
                            x="9"
                            y="9"
                            width="13"
                            height="13"
                            rx="2"
                            ry="2"
                          />
                          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                        </svg>
                        Copy URL
                      </>
                    )}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMode("edit")}
                  className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-text-secondary transition-colors hover:border-border-active hover:text-text-primary"
                  title="Edit (e)"
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                  </svg>
                  Edit
                </button>

                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-text-secondary transition-colors hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50"
                >
                  {deleting ? (
                    <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
                  ) : (
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <polyline points="3 6 5 6 21 6" />
                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                    </svg>
                  )}
                  Delete
                </button>
              </div>
            </>
          ) : (
            /* EDIT MODE ACTIONS */
            <>
              <div className="text-xs text-text-muted">
                <kbd className="px-1.5 py-0.5 bg-bg-tertiary border border-border rounded">
                  ⌘↵
                </kbd>{" "}
                to save
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMode("view")}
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
            </>
          )}
        </div>
      </div>
    </div>
  );
}
