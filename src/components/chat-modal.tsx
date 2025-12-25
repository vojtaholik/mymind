"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { useChat, type ImageAttachment, type ToolCallStartEvent } from "@/hooks/use-chat";
import type { ChatMessage, ToolCall, ImageMediaType } from "@/types/chat";

interface ChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  onToolCallStart?: (toolCall: ToolCallStartEvent) => void;
  onToolCallResult?: (toolCallId: string, success: boolean) => void;
}

const ACCEPTED_IMAGE_TYPES: ImageMediaType[] = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
];

export function ChatModal({ isOpen, onClose, onToolCallStart, onToolCallResult }: ChatModalProps) {
  const { messages, isLoading, error, sendMessage, clearMessages } = useChat({
    onToolCallStart,
    onToolCallResult,
  });
  const [input, setInput] = useState("");
  const [pendingImage, setPendingImage] = useState<ImageAttachment | null>(
    null
  );
  const [isDragging, setIsDragging] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dragCounterRef = useRef(0);

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Focus input when modal opens
  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus();
    }
  }, [isOpen]);

  // Handle ESC key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Process dropped/pasted file
  const processImageFile = useCallback(async (file: File) => {
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type as ImageMediaType)) {
      console.warn("Unsupported image type:", file.type);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      // Remove the data URL prefix to get just the base64
      const base64 = result.split(",")[1];
      setPendingImage({
        base64,
        mediaType: file.type as ImageMediaType,
      });
    };
    reader.readAsDataURL(file);
  }, []);

  // Drag and drop handlers
  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current++;
    if (e.dataTransfer.types.includes("Files")) {
      setIsDragging(true);
    }
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current--;
    if (dragCounterRef.current === 0) {
      setIsDragging(false);
    }
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      dragCounterRef.current = 0;

      const files = Array.from(e.dataTransfer.files);
      const imageFile = files.find((f) =>
        ACCEPTED_IMAGE_TYPES.includes(f.type as ImageMediaType)
      );
      if (imageFile) {
        processImageFile(imageFile);
      }
    },
    [processImageFile]
  );

  // Handle paste
  const handlePaste = useCallback(
    (e: React.ClipboardEvent) => {
      const items = Array.from(e.clipboardData.items);
      const imageItem = items.find((item) =>
        ACCEPTED_IMAGE_TYPES.includes(item.type as ImageMediaType)
      );
      if (imageItem) {
        e.preventDefault();
        const file = imageItem.getAsFile();
        if (file) {
          processImageFile(file);
        }
      }
    },
    [processImageFile]
  );

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if ((!input.trim() && !pendingImage) || isLoading) return;

      const message = input;
      const image = pendingImage;
      setInput("");
      setPendingImage(null);
      await sendMessage(message, image ?? undefined);
    },
    [input, pendingImage, isLoading, sendMessage]
  );

  const clearPendingImage = useCallback(() => {
    setPendingImage(null);
  }, []);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div
        className={`relative w-full max-w-2xl h-[80vh] mx-4 bg-bg-secondary border rounded-lg shadow-2xl flex flex-col animate-fade-in transition-colors ${
          isDragging ? "border-accent border-2" : "border-border"
        }`}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        {/* Drag overlay */}
        {isDragging && (
          <div className="absolute inset-0 bg-accent/10 backdrop-blur-sm z-10 flex items-center justify-center rounded-lg">
            <div className="text-accent text-lg font-medium">
              Drop image here
            </div>
          </div>
        )}
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="w-2 h-2 rounded-full bg-accent animate-pulse-glow" />
            <span className="text-sm text-text-secondary">mymind chat</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={clearMessages}
              className="px-2 py-1 text-xs text-text-muted hover:text-text-secondary transition-colors"
              title="Clear chat"
            >
              clear
            </button>
            <button
              onClick={onClose}
              className="p-1 text-text-muted hover:text-text-primary transition-colors"
              title="Close (ESC)"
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
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full text-center text-text-muted">
              <p className="text-sm">
                Ask me to save bookmarks, take notes, or search your mind.
              </p>
              <p className="text-xs mt-2 opacity-60">
                Try: "save https://..." or drop an image to save it
              </p>
            </div>
          )}

          {messages.map((message, idx) => (
            <MessageBubble key={idx} message={message} />
          ))}

          {error && (
            <div className="px-3 py-2 text-sm text-red-400 bg-red-950/30 border border-red-900/50 rounded">
              {error}
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <form onSubmit={handleSubmit} className="p-4 border-t border-border">
          {/* Image preview */}
          {pendingImage && (
            <div className="mb-3 relative inline-block">
              <img
                src={`data:${pendingImage.mediaType};base64,${pendingImage.base64}`}
                alt="Pending upload"
                className="max-h-32 rounded-lg border border-border"
              />
              <button
                type="button"
                onClick={clearPendingImage}
                className="absolute -top-2 -right-2 w-6 h-6 bg-bg-secondary border border-border rounded-full flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-bg-tertiary transition-colors"
                title="Remove image"
              >
                <svg
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>
          )}
          <div className="flex gap-2">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onPaste={handlePaste}
              placeholder={
                isLoading
                  ? "thinking..."
                  : pendingImage
                  ? "add a message (optional)..."
                  : "ask mymind..."
              }
              disabled={isLoading}
              className="flex-1 px-4 py-2 bg-bg-tertiary border border-border rounded-lg text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none disabled:opacity-50 transition-colors"
            />
            <button
              type="submit"
              disabled={isLoading || (!input.trim() && !pendingImage)}
              className="px-4 py-2 bg-accent text-bg-primary font-medium rounded-lg hover:bg-accent-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {isLoading ? (
                <svg
                  className="w-5 h-5 animate-spin"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  />
                </svg>
              ) : (
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"
                  />
                </svg>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";

  // Extract text and images from content
  const renderContent = () => {
    if (typeof message.content === "string") {
      return (
        message.content || (
          <span className="text-text-muted italic">thinking...</span>
        )
      );
    }

    // Multimodal content
    if (Array.isArray(message.content)) {
      return (
        <div className="space-y-2">
          {message.content.map((block, idx) => {
            if (block.type === "image") {
              return (
                <img
                  key={idx}
                  src={`data:${block.source.media_type};base64,${block.source.data}`}
                  alt="User uploaded"
                  className="max-h-48 rounded-lg"
                />
              );
            }
            if (block.type === "text") {
              return (
                <div key={idx} className="whitespace-pre-wrap">
                  {block.text}
                </div>
              );
            }
            return null;
          })}
        </div>
      );
    }

    return <span className="text-text-muted italic">thinking...</span>;
  };

  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] ${
          isUser
            ? "bg-accent/20 border-accent/30"
            : "bg-bg-tertiary border-border"
        } border rounded-lg px-4 py-3`}
      >
        {/* Message content */}
        <div className="text-sm text-text-primary">{renderContent()}</div>

        {/* Tool calls (only for assistant messages) */}
        {message.role === "assistant" &&
          message.toolCalls &&
          message.toolCalls.length > 0 && (
            <div className="mt-3 space-y-2">
              {message.toolCalls.map((toolCall) => (
                <ToolCallIndicator key={toolCall.id} toolCall={toolCall} />
              ))}
            </div>
          )}
      </div>
    </div>
  );
}

function ToolCallIndicator({ toolCall }: { toolCall: ToolCall }) {
  const [expanded, setExpanded] = useState(false);

  const statusIcon = {
    pending: "⏳",
    running: "⚡",
    done: "✓",
    error: "✗",
  }[toolCall.status];

  const statusColor = {
    pending: "text-yellow-400",
    running: "text-accent",
    done: "text-green-400",
    error: "text-red-400",
  }[toolCall.status];

  return (
    <div className="bg-bg-secondary border border-border rounded text-xs">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-2 px-3 py-2 hover:bg-bg-tertiary transition-colors"
      >
        <span className={statusColor}>{statusIcon}</span>
        <span className="text-text-secondary font-medium">{toolCall.name}</span>
        <span className="ml-auto text-text-muted">{expanded ? "▼" : "▶"}</span>
      </button>

      {expanded && (
        <div className="px-3 py-2 border-t border-border space-y-2">
          {/* Input */}
          <div>
            <div className="text-text-muted mb-1">input:</div>
            <pre className="text-text-secondary bg-bg-primary p-2 rounded overflow-x-auto">
              {JSON.stringify(toolCall.input, null, 2)}
            </pre>
          </div>

          {/* Result */}
          {(toolCall.result || toolCall.error) && (
            <div>
              <div className="text-text-muted mb-1">
                {toolCall.error ? "error:" : "result:"}
              </div>
              <pre
                className={`${
                  toolCall.error ? "text-red-400" : "text-text-secondary"
                } bg-bg-primary p-2 rounded overflow-x-auto max-h-48`}
              >
                {toolCall.error || JSON.stringify(toolCall.result, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
