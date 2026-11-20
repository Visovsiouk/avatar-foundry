"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface ImageUploaderProps {
  label: string;
  sublabel: string;
  icon: string;
  /**
   * The fal URL, a local preview, and the original file. The file is handed
   * back because image analysis works on the bytes rather than the URL — it
   * runs on our key, before the user has pasted theirs.
   */
  onImageUploaded: (url: string, preview: string, file: File) => void;
  /**
   * Sends the file to fal on the user's key and resolves to its URL. Injected
   * rather than done here so this component stays presentational and the
   * credential never passes through it.
   */
  upload: (file: File) => Promise<string>;
  onUploadError?: (message: string) => void;
  previewUrl?: string;
  onClear: () => void;
  required?: boolean;
  /**
   * A file supplied from outside — the bundled sample pair. It runs through
   * exactly the same path as a hand-picked file, which is the point: this
   * component owns the object-URL lifecycle, and routing samples around it
   * would mean a second place that leaks previews.
   */
  pendingFile?: File | null;
  /** Fires once `pendingFile` has been taken, so the parent can drop it. */
  onPendingConsumed?: () => void;
}

export default function ImageUploader({
  label,
  sublabel,
  icon,
  onImageUploaded,
  upload,
  onUploadError,
  previewUrl,
  onClear,
  required = false,
  pendingFile = null,
  onPendingConsumed,
}: ImageUploaderProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  /**
   * The object URL this component most recently handed to its parent.
   *
   * Blob URLs pin their blob in memory until revoked, so without this every
   * upload leaked an image for the lifetime of the page. This component
   * created them, so it owns releasing them: when one is replaced, when the
   * image is cleared, and on unmount.
   */
  const previewUrlRef = useRef<string | null>(null);

  const releasePreview = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
  }, []);

  useEffect(() => releasePreview, [releasePreview]);

  const handleClear = useCallback(() => {
    releasePreview();
    onClear();
  }, [onClear, releasePreview]);

  const uploadFile = useCallback(
    async (file: File) => {
      setIsUploading(true);
      // Shown immediately so the user sees their image before the round-trip
      // finishes. Only the returned fal URL is durable enough to persist.
      const preview = URL.createObjectURL(file);
      // The outgoing one is about to be replaced on screen either way.
      releasePreview();
      try {
        const url = await upload(file);
        previewUrlRef.current = preview;
        onImageUploaded(url, preview, file);
      } catch (err) {
        // Never reached the parent, so release it here rather than tracking it.
        URL.revokeObjectURL(preview);
        const message =
          err instanceof Error ? err.message : "Failed to upload image.";
        console.error("Upload error:", err);
        onUploadError?.(message);
      } finally {
        setIsUploading(false);
        // Reset file input so the same file can be re-selected
        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
      }
    },
    [onImageUploaded, onUploadError, releasePreview, upload]
  );

  useEffect(() => {
    if (!pendingFile) return;
    uploadFile(pendingFile);
    onPendingConsumed?.();
  }, [onPendingConsumed, pendingFile, uploadFile]);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const file = e.dataTransfer.files[0];
      if (file && file.type.startsWith("image/")) {
        uploadFile(file);
      }
    },
    [uploadFile]
  );

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
        uploadFile(file);
      }
    },
    [uploadFile]
  );

  return (
    <div className="flex flex-col gap-2">
      <label className="font-display text-sm tracking-wider text-forge-accent uppercase">
        {label}
        {required && <span className="text-forge-danger ml-1">*</span>}
      </label>
      <p className="text-xs text-forge-muted font-body">{sublabel}</p>

      {previewUrl ? (
        <div className="relative group rounded-lg overflow-hidden border border-forge-border bg-forge-surface">
          <img
            src={previewUrl}
            alt={label}
            className="w-full h-56 object-contain bg-black/20"
          />
          <button
            onClick={handleClear}
            className="absolute top-2 right-2 w-8 h-8 rounded-full bg-forge-bg/80 border border-forge-border
                       text-forge-muted hover:text-forge-danger hover:border-forge-danger
                       flex items-center justify-center transition-all opacity-0 group-hover:opacity-100"
            title="Remove image"
          >
            ✕
          </button>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`
            relative h-56 rounded-lg border-2 border-dashed cursor-pointer
            flex flex-col items-center justify-center gap-3
            transition-all duration-300
            ${
              isDragging
                ? "border-forge-accent bg-forge-accent/5 scale-[1.02]"
                : "border-forge-border bg-forge-surface/50 hover:border-forge-accent/40 hover:bg-forge-surface"
            }
            ${isUploading ? "pointer-events-none opacity-60" : ""}
          `}
        >
          {isUploading ? (
            <>
              <div className="w-8 h-8 border-2 border-forge-accent border-t-transparent rounded-full animate-spin" />
              <span className="text-sm text-forge-muted font-body">
                Uploading...
              </span>
            </>
          ) : (
            <>
              <span className="text-3xl">{icon}</span>
              <span className="text-sm text-forge-muted font-body">
                Drop image here or click to browse
              </span>
              <span className="text-xs text-forge-muted/60 font-body">
                PNG, JPG, WEBP up to 10MB
              </span>
            </>
          )}
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileSelect}
        className="hidden"
      />
    </div>
  );
}
