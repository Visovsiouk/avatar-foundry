"use client";

import { getItemTypeOptions, gripArrow } from "@/lib/page-utils";

const CATEGORY_OPTIONS: { value: string; label: string }[] = [
  { value: "held-weapon", label: "Held Weapon" },
  { value: "shield", label: "Shield" },
  { value: "worn-head", label: "Head Armor" },
  { value: "worn-body", label: "Body Armor" },
  { value: "worn-hands", label: "Hand Armor" },
  { value: "worn-feet", label: "Foot Armor" },
  { value: "accessory", label: "Accessory" },
];

/** Inline SVG caret, since a `background-image` is the only way to restyle a
 * native select arrow. */
function caret(fill: string) {
  return {
    backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='8' viewBox='0 0 8 8'%3E%3Cpath fill='%23${fill}' d='M0 2l4 4 4-4z'/%3E%3C/svg%3E")`,
    backgroundRepeat: "no-repeat",
    backgroundPosition: "right 6px center",
  } as const;
}

/**
 * Cycles the grip through the four corners.
 *
 * This one is clickable because it is the answer the model gets wrong most
 * consequentially: `calculateFlips` mirrors the item to match it, so a wrong
 * quadrant produces a backwards weapon in a picture the user paid for, with
 * nothing on screen to explain why.
 */
const QUADRANTS = [
  "bottom-left",
  "bottom-right",
  "top-right",
  "top-left",
] as const;

export function nextQuadrant(current: string): string {
  const index = QUADRANTS.indexOf(current as (typeof QUADRANTS)[number]);
  return QUADRANTS[(index + 1) % QUADRANTS.length];
}

function orientationNote(category: string): string {
  if (category === "held-weapon") return "✓ Auto-orient enabled";
  if (category === "shield") return "✓ Arm-side orient";
  return "✓ No orient needed";
}

interface EquipmentAnalysisProps {
  itemType: string;
  category: string;
  gripQuadrant: string;
  description: string;
  isAnalyzing: boolean;
  /** The model's guesses are editable — it is right most of the time, and
   * wrong in ways the user can see at a glance. */
  onItemTypeChange: (itemType: string) => void;
  onCategoryChange: (category: string) => void;
  onGripQuadrantChange: (gripQuadrant: string) => void;
  onDescriptionChange: (description: string) => void;
}

/**
 * What the vision model made of the uploaded equipment, and the controls to
 * correct it.
 *
 * Purely presentational: the cascading consequences of changing an item type
 * or category — clearing the prompt, re-suggesting an aspect ratio — belong to
 * the page, which is the only place that knows about the character.
 */
export default function EquipmentAnalysis({
  itemType,
  category,
  gripQuadrant,
  description,
  isAnalyzing,
  onItemTypeChange,
  onCategoryChange,
  onGripQuadrantChange,
  onDescriptionChange,
}: EquipmentAnalysisProps) {
  const itemOptions = getItemTypeOptions(category);

  return (
    <div className="flex flex-col gap-3 animate-fade-in p-4 rounded-lg border border-forge-border/50 bg-forge-surface/30">
      <div className="flex items-center justify-between">
        <label className="font-display text-sm tracking-wider text-forge-accent uppercase">
          AI Analysis
        </label>
        {isAnalyzing && (
          <span className="flex items-center gap-2 text-xs text-forge-muted font-body">
            <span className="w-3 h-3 border border-forge-accent border-t-transparent rounded-full animate-spin" />
            Analyzing...
          </span>
        )}
      </div>

      {/* Shown whenever analysis is not in flight, including when it failed or
          returned nothing. Hiding these behind a successful identification is
          what made "pick the item type below" a promise with no way to keep
          it. */}
      {!isAnalyzing && (
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Item type"
            value={itemType}
            onChange={(e) => onItemTypeChange(e.target.value)}
            className="text-xs px-2 py-1 rounded-full bg-forge-accent/15 text-forge-accent font-body font-semibold border border-forge-accent/30 appearance-none cursor-pointer hover:bg-forge-accent/25 transition-all focus:outline-none focus:ring-1 focus:ring-forge-accent/40 pr-6"
            style={caret("d4a847")}
          >
            {!itemType && (
              <option value="" className="bg-forge-bg text-forge-text">
                Pick an item type…
              </option>
            )}
            {itemOptions.map((opt) => (
              <option
                key={opt}
                value={opt}
                className="bg-forge-bg text-forge-text"
              >
                {opt}
              </option>
            ))}
            {/* The model can name something the list doesn't cover; keep its
                answer selectable rather than silently replacing it. */}
            {!!itemType && !itemOptions.includes(itemType) && (
              <option value={itemType} className="bg-forge-bg text-forge-text">
                {itemType}
              </option>
            )}
          </select>

          <select
            aria-label="Item category"
            value={category}
            onChange={(e) => onCategoryChange(e.target.value)}
            className="text-xs px-2 py-1 rounded-full bg-forge-surface text-forge-muted font-body border border-forge-border appearance-none cursor-pointer hover:border-forge-accent/40 transition-all focus:outline-none focus:ring-1 focus:ring-forge-accent/40 pr-6"
            style={caret("9ca3af")}
          >
            {CATEGORY_OPTIONS.map(({ value, label }) => (
              <option
                key={value}
                value={value}
                className="bg-forge-bg text-forge-text"
              >
                {label}
              </option>
            ))}
          </select>

          {category === "held-weapon" && (
            <button
              type="button"
              onClick={() => onGripQuadrantChange(nextQuadrant(gripQuadrant))}
              title="Click to correct — this decides which way the item gets flipped"
              className="text-xs px-2 py-1 rounded-full bg-forge-surface text-forge-muted font-body border border-forge-border hover:border-forge-accent/40 hover:text-forge-accent transition-all"
            >
              hilt {gripArrow(gripQuadrant)}
            </button>
          )}
          <span className="text-[10px] text-forge-success font-body">
            {orientationNote(category)}
          </span>
        </div>
      )}

      <textarea
        aria-label="Equipment description"
        value={description}
        onChange={(e) => onDescriptionChange(e.target.value)}
        placeholder="AI will auto-describe..."
        rows={2}
        className={`w-full px-3 py-2 rounded-lg
                   bg-forge-surface border border-forge-border
                   text-forge-text placeholder:text-forge-muted/40
                   font-body text-xs leading-relaxed
                   focus:outline-none focus:border-forge-accent/60
                   resize-none transition-all
                   ${isAnalyzing ? "opacity-60" : ""}`}
      />
    </div>
  );
}
