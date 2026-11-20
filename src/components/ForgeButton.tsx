"use client";

import { formatCost } from "@/lib/pricing";

interface ForgeButtonProps {
  onForge: () => void;
  isGenerating: boolean;
  /** False when the forge would fail or cost nothing useful — no key, no
   * character, no prompt. */
  canForge: boolean;
  /** Drives the label: a missing key is the one blocker worth naming, because
   * it is the one the user can act on immediately. */
  hasKey: boolean;
  /** Exact price of this forge, or null while a dimension is still unknown. */
  cost: number | null;
}

export default function ForgeButton({
  onForge,
  isGenerating,
  canForge,
  hasKey,
  cost,
}: ForgeButtonProps) {
  const disabled = isGenerating || !canForge;

  return (
    <div className="flex flex-col gap-2">
    <button
      onClick={onForge}
      disabled={disabled}
      className={`
        w-full py-4 rounded-lg font-display text-sm tracking-widest uppercase
        transition-all duration-300 relative overflow-hidden
        ${
          isGenerating
            ? "bg-forge-accent/20 text-forge-accent cursor-wait"
            : !canForge
            ? "bg-forge-border text-forge-muted cursor-not-allowed"
            : "bg-gradient-to-r from-forge-accent to-forge-accent-dim text-forge-bg hover:shadow-lg hover:shadow-forge-accent/20 hover:scale-[1.01] active:scale-[0.99]"
        }
      `}
    >
      {isGenerating ? (
        <span className="flex items-center justify-center gap-3">
          <span className="w-4 h-4 border-2 border-forge-accent border-t-transparent rounded-full animate-spin" />
          Forging...
        </span>
      ) : !hasKey ? (
        "Add your fal key to forge"
      ) : (
        "⚒ Forge Equipment"
      )}
      {isGenerating && <div className="absolute inset-0 shimmer" />}
    </button>

      {/* The price before the click, not after. It is computed from the real
          image dimensions and the chosen model, so it moves when they do. */}
      {cost !== null && !isGenerating && (
        <p className="text-center text-xs text-forge-muted font-body">
          <span className="text-forge-text">{formatCost(cost)}</span> on your
          fal account
        </p>
      )}
    </div>
  );
}
