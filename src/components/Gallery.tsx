"use client";

import { useEffect, useState } from "react";
import { GenerationResult } from "@/lib/types";

/** A result, optionally carrying the local thumbnail saved alongside it. */
export type GalleryItem = GenerationResult & { resultThumb?: Blob };

interface GalleryProps {
  results: GalleryItem[];
  onSelect: (result: GenerationResult) => void;
}

/**
 * Object URLs for the stored thumbnails, revoked when the set changes.
 *
 * The grid renders from these rather than from fal so it paints instantly,
 * works offline, and cannot show a broken image if a remote URL ever stops
 * resolving. Full size is fetched only on a deliberate click.
 */
function useThumbnailUrls(results: GalleryItem[]): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    const created: Record<string, string> = {};
    for (const result of results) {
      if (result.resultThumb) {
        created[result.id] = URL.createObjectURL(result.resultThumb);
      }
    }
    setUrls(created);

    return () => {
      for (const url of Object.values(created)) URL.revokeObjectURL(url);
    };
  }, [results]);

  return urls;
}

export default function Gallery({ results, onSelect }: GalleryProps) {
  const thumbnailUrls = useThumbnailUrls(results);

  if (results.length === 0) {
    return (
      <div className="text-center py-16 animate-fade-in">
        <div className="text-4xl mb-4 opacity-30">⚔️</div>
        <p className="text-forge-muted font-body text-sm">
          Your forged creations will appear here
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 animate-fade-in">
      {results.map((result, index) => (
        <button
          key={result.id}
          onClick={() => onSelect(result)}
          className="group relative rounded-lg overflow-hidden border border-forge-border
                     bg-forge-surface hover:border-forge-accent/40 transition-all duration-300
                     hover:scale-[1.02] hover:shadow-lg hover:shadow-forge-accent/5"
          style={{ animationDelay: `${index * 80}ms` }}
        >
          <img
            src={thumbnailUrls[result.id] ?? result.resultImageUrl}
            alt={result.params.prompt}
            className="w-full aspect-square object-cover"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-forge-bg/90 via-transparent to-transparent
                          opacity-0 group-hover:opacity-100 transition-opacity duration-300
                          flex flex-col justify-end p-3"
          >
            <p className="text-xs text-forge-text font-body line-clamp-2">
              {result.params.prompt}
            </p>
            <span className="text-[10px] text-forge-muted mt-1 font-body">
              {new Date(result.createdAt).toLocaleTimeString()}
            </span>
          </div>
        </button>
      ))}
    </div>
  );
}
