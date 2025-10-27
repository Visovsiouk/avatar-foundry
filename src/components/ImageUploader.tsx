"use client";

import { useCallback, useRef, useState } from "react";

interface ImageUploaderProps {
  label: string;
  sublabel: string;
  icon: string;
  onImageUploaded: (url: string, preview: string) => void;
  previewUrl?: string;
  onClear: () => void;
  required?: boolean;
}

export default function ImageUploader({
  label,
  sublabel,
  icon,
  onImageUploaded,
  previewUrl,
  onClear,
  required = false,
}: ImageUploaderProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const uploadFile = useCallback(
    async (file: File) => {
      setIsUploading(true);
      try {
        // Create local preview
        const preview = URL.createObjectURL(file);

        // Upload to fal storage via our API
        const formData = new FormData();
        formData.append("file", file);

        const res = await fetch("/api/upload", {
          method: "POST",
          body: formData,
        });

        if (!res.ok) {
          throw new Error("Upload failed");
        }

        const data = await res.json();
        onImageUploaded(data.url, preview);
      } catch (err) {
        console.error("Upload error:", err);
        alert("Failed to upload image. Please try again.");
      } finally {
        setIsUploading(false);
        // Reset file input so the same file can be re-selected
        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
      }
    },
    [onImageUploaded]
  );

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
            onClick={onClear}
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
