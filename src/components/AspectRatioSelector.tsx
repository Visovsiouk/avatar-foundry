"use client";

import { useEffect, useRef } from "react";
import { AspectRatio } from "@/lib/types";

interface AspectRatioSelectorProps {
  value: AspectRatio;
  onChange: (value: AspectRatio) => void;
  suggestedRatio?: AspectRatio;
}

const RATIOS: { value: AspectRatio; label: string; icon: string; desc: string }[] = [
  { value: "1:1", label: "1:1", icon: "■", desc: "Square" },
  { value: "3:4", label: "3:4", icon: "▯", desc: "Portrait" },
  { value: "2:3", label: "2:3", icon: "▯", desc: "Tall portrait" },
  { value: "9:16", label: "9:16", icon: "▯", desc: "Phone / very tall" },
  { value: "4:3", label: "4:3", icon: "▬", desc: "Landscape" },
  { value: "16:9", label: "16:9", icon: "▬", desc: "Wide" },
];

// Auto-suggest aspect ratio based on item type
export function suggestAspectRatio(itemType: string, category: string): AspectRatio {
  if (category.startsWith("worn-") || category === "accessory") {
    return "1:1"; // Worn items don't need extra space
  }

  const item = itemType.toLowerCase();

  // Large weapons that need tall canvas
  if (/greatsword|greataxe|halberd|polearm|spear|pike|longbow|staff|quarterstaff|trident|javelin/.test(item)) {
    return "2:3";
  }

  // Medium weapons — slight portrait helps
  if (/longsword|bastard sword|battle axe|war hammer|crossbow/.test(item)) {
    return "3:4";
  }

  // Small items — square is fine
  return "1:1";
}

export default function AspectRatioSelector({
  value,
  onChange,
  suggestedRatio,
}: AspectRatioSelectorProps) {
  const prevSuggestion = useRef<AspectRatio | undefined>(undefined);

  // Auto-apply suggestion when it changes to a new value
  useEffect(() => {
    if (suggestedRatio && suggestedRatio !== prevSuggestion.current) {
      prevSuggestion.current = suggestedRatio;
      onChange(suggestedRatio);
    }
  }, [suggestedRatio, onChange]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <label className="font-display text-sm tracking-wider text-forge-accent uppercase">
          Canvas Size
        </label>
        {suggestedRatio && suggestedRatio !== value && (
          <button
            onClick={() => onChange(suggestedRatio)}
            className="text-[10px] text-forge-accent hover:text-forge-accent/80 font-body transition-colors"
          >
            Use suggested: {suggestedRatio} →
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {RATIOS.map((r) => {
          const isSuggested = r.value === suggestedRatio;
          const isActive = r.value === value;
          return (
            <button
              key={r.value}
              onClick={() => onChange(r.value)}
              className={`
                flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-body
                border transition-all duration-200
                ${isActive
                  ? "border-forge-accent bg-forge-accent/15 text-forge-accent font-semibold"
                  : isSuggested
                  ? "border-forge-accent/40 bg-forge-surface text-forge-muted hover:text-forge-accent"
                  : "border-forge-border bg-forge-surface text-forge-muted hover:border-forge-accent/30 hover:text-forge-accent"
                }
              `}
            >
              <span className="text-[10px] opacity-60">{r.icon}</span>
              {r.label}
              {isSuggested && !isActive && (
                <span className="text-[9px] text-forge-accent">★</span>
              )}
            </button>
          );
        })}
      </div>
      <p className="text-[10px] text-forge-muted/60 font-body">
        {suggestedRatio && suggestedRatio !== "1:1"
          ? `Taller canvas suggested for ${value === suggestedRatio ? "this" : "large"} weapon — gives room for the full blade length.`
          : "Use taller ratios (3:4, 2:3) for large weapons like greatswords and halberds."}
      </p>
    </div>
  );
}
