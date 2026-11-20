"use client";

import { GenerationResult } from "@/lib/types";
import { useEffect } from "react";

interface ResultModalProps {
  result: GenerationResult | null;
  onClose: () => void;
  onReuse: (result: GenerationResult) => void;
}

export default function ResultModal({
  result,
  onClose,
  onReuse,
}: ResultModalProps) {
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [onClose]);

  if (!result) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-forge-bg/80 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="relative max-w-4xl w-full max-h-[90vh] bg-forge-surface border border-forge-border
                    rounded-xl overflow-hidden shadow-2xl animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-forge-border">
          <h3 className="font-display text-forge-accent tracking-wider text-sm uppercase">
            Forged Result
          </h3>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center
                       text-forge-muted hover:text-forge-text hover:bg-forge-border transition-all"
          >
            ✕
          </button>
        </div>

        {/* Content */}
        <div className="flex flex-col lg:flex-row overflow-auto max-h-[calc(90vh-120px)]">
          {/* Main result image */}
          <div className="flex-1 p-4 flex items-center justify-center bg-black/20">
            <img
              src={result.resultImageUrl}
              alt="Generated result"
              className="max-w-full max-h-[60vh] object-contain rounded-lg"
            />
          </div>

          {/* Details sidebar */}
          <div className="w-full lg:w-72 p-6 border-t lg:border-t-0 lg:border-l border-forge-border flex flex-col gap-4">
            {/* Source images */}
            <div className="flex gap-3">
              <div className="flex-1">
                <p className="text-[10px] text-forge-muted font-display tracking-wider uppercase mb-1">
                  Character
                </p>
                <img
                  src={result.characterImageUrl}
                  alt="Character"
                  className="w-full aspect-square object-cover rounded border border-forge-border"
                />
              </div>
              {result.equipmentImageUrl && (
                <div className="flex-1">
                  <p className="text-[10px] text-forge-muted font-display tracking-wider uppercase mb-1">
                    Equipment
                  </p>
                  <img
                    src={result.equipmentImageUrl}
                    alt="Equipment"
                    className="w-full aspect-square object-cover rounded border border-forge-border"
                  />
                </div>
              )}
            </div>

            {/* Prompt */}
            <div>
              <p className="text-[10px] text-forge-muted font-display tracking-wider uppercase mb-1">
                Prompt
              </p>
              <p className="text-xs text-forge-text/80 font-body leading-relaxed">
                {result.params.prompt}
              </p>
            </div>

            {/* Model */}
            <div>
              <p className="text-[10px] text-forge-muted font-display tracking-wider uppercase mb-1">
                Model
              </p>
              <p className="text-xs text-forge-text/80 font-body">
                {result.params.model}
              </p>
            </div>

            {/* Request id — the only handle on a generation now that there is
                no server log. Users quote it for support and can match it
                against their own fal dashboard. */}
            {result.requestId && (
              <div>
                <p className="text-[10px] text-forge-muted font-display tracking-wider uppercase mb-1">
                  Request ID
                </p>
                <p className="text-xs text-forge-text/60 font-mono break-all select-all">
                  {result.requestId}
                </p>
              </div>
            )}

            {/* Actions */}
            <div className="flex flex-col gap-2 mt-auto">
              <a
                href={result.resultImageUrl}
                target="_blank"
                rel="noopener noreferrer"
                download
                className="w-full px-4 py-2.5 rounded-lg text-center text-sm font-body
                           bg-forge-accent text-forge-bg font-semibold
                           hover:bg-forge-accent/90 transition-all"
              >
                ⬇ Download Image
              </a>
              <button
                onClick={() => {
                  onReuse(result);
                  onClose();
                }}
                className="w-full px-4 py-2.5 rounded-lg text-center text-sm font-body
                           border border-forge-border text-forge-muted
                           hover:border-forge-accent/40 hover:text-forge-accent transition-all"
              >
                ↻ Use as new character
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
