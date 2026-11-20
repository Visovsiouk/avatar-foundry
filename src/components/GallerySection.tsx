"use client";

import Gallery, { type GalleryItem } from "@/components/Gallery";
import { GenerationResult } from "@/lib/types";

interface GallerySectionProps {
  results: GalleryItem[];
  isExporting: boolean;
  onSelect: (result: GenerationResult) => void;
  onExport: () => void;
}

export default function GallerySection({
  results,
  isExporting,
  onSelect,
  onExport,
}: GallerySectionProps) {
  const hasResults = results.length > 0;

  return (
    <section className="mt-12 pt-8 border-t border-forge-border/30">
      <div className="flex items-center justify-between mb-6 gap-4">
        <h2 className="font-display text-sm tracking-wider text-forge-accent uppercase">
          Past Creations
        </h2>
        {hasResults && (
          <div className="flex items-center gap-3">
            <span className="text-xs text-forge-muted font-body">
              {results.length} generation{results.length !== 1 ? "s" : ""}
            </span>
            <button
              onClick={onExport}
              disabled={isExporting}
              className="text-xs font-body px-3 py-1.5 rounded border border-forge-border
                         text-forge-muted hover:text-forge-accent hover:border-forge-accent/40
                         disabled:opacity-50 disabled:cursor-wait transition-all"
            >
              {isExporting ? "Packing…" : "⬇ Export all"}
            </button>
          </div>
        )}
      </div>

      <Gallery results={results} onSelect={onSelect} />

      {/* Say plainly where this lives. Browser storage is one cleared-data away
          from gone, and the export is the only real backup. */}
      {hasResults && (
        <p className="mt-6 text-[11px] text-forge-muted/60 font-body">
          Your gallery is saved on this device only. Clearing your browser data
          removes it — use <span className="text-forge-muted">Export all</span>{" "}
          to keep a copy of the full-size images and their settings.
        </p>
      )}
    </section>
  );
}
