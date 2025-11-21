"use client";

import { useState, useMemo, useEffect, useCallback } from "react";
import { GripTarget, ItemCategory } from "@/lib/types";
import {
  PROMPT_TEMPLATES,
  getGripWord,
  getBeltDescription,
  getAccessoryDescription,
  getTwoHandedDescription,
  isGreatWeapon,
} from "@/lib/equipment";

interface PromptInputProps {
  value: string;
  onChange: (value: string) => void;
  onGripTargetChange?: (target: GripTarget) => void;
  onMirrorChange?: (mirror: boolean) => void;
  onPoseRefChange?: (poseRef: string) => void;
  itemType?: string;
  itemCategory?: string;
}

// ────────────────────────────────────────────
// DEV MODE CHECK
// ────────────────────────────────────────────

const isDev = process.env.NODE_ENV === "development";

// ────────────────────────────────────────────
// COMPONENT
// ────────────────────────────────────────────

export default function PromptInput({
  value,
  onChange,
  onGripTargetChange,
  onMirrorChange,
  onPoseRefChange,
  itemType,
  itemCategory,
}: PromptInputProps) {
  const item = itemType || "weapon";
  const category = (itemCategory || "held-weapon") as ItemCategory;
  const grip = getGripWord(item);
  const [activeId, setActiveId] = useState("");

  // Build resolved templates
  const resolvedTemplates = useMemo(() => {
    const isGreat = isGreatWeapon(item);

    const filtered = PROMPT_TEMPLATES.filter((t) => {
      if (!t.categories.includes(category)) return false;
      if (isGreat && t.excludeGreatWeapons) return false;
      if (!isGreat && t.onlyGreatWeapons) return false;
      if (t.itemFilter && !t.itemFilter(item)) return false;
      return true;
    });

    return filtered.map((t) => {
      let prompt = t.template
        .replace(/\{item\}/g, item)
        .replace(/\{grip\}/g, grip);

      if (t.id === "at-hip") {
        prompt = prompt.replace("{beltDescription}", getBeltDescription(item, grip));
      }
      if (t.id === "accessory") {
        prompt = prompt.replace("{accessoryDescription}", getAccessoryDescription(item));
      }
      if (t.id === "two-hands") {
        const override = getTwoHandedDescription(item, grip);
        if (override) prompt = override;
      }

      return { ...t, prompt };
    });
  }, [item, category, grip]);

  const applyTemplate = useCallback((t: (typeof resolvedTemplates)[number]) => {
    setActiveId(t.id);
    onChange(t.prompt);
    onGripTargetChange?.(t.gripTarget);
    onMirrorChange?.(t.useMirror || false);
    onPoseRefChange?.(t.poseRef || "");
  }, [onChange, onGripTargetChange, onMirrorChange, onPoseRefChange]);

  // Auto-select first template when templates change (new item uploaded)
  useEffect(() => {
    if (resolvedTemplates.length > 0) {
      applyTemplate(resolvedTemplates[0]);
    }
  }, [resolvedTemplates, applyTemplate]);

  // Handle template selection
  const handleTemplateSelect = (id: string) => {
    const t = resolvedTemplates.find((t) => t.id === id);
    if (t) {
      applyTemplate(t);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      {/* Template select — always visible */}
      <div className="flex flex-col gap-2">
        <label className="font-display text-sm tracking-wider text-forge-accent uppercase">
          Equipment Placement
        </label>
        <div className="flex flex-wrap gap-2">
          {resolvedTemplates.map((t) => (
            <button
              key={t.id}
              onClick={() => handleTemplateSelect(t.id)}
              className={`
                px-4 py-2 text-xs font-body rounded-lg
                border transition-all duration-200
                ${activeId === t.id
                  ? "border-forge-accent bg-forge-accent/15 text-forge-accent font-semibold"
                  : "border-forge-border bg-forge-surface text-forge-muted hover:text-forge-accent hover:border-forge-accent/40"
                }
              `}
            >
              {t.label}
            </button>
          ))}
        </div>
        {resolvedTemplates.length === 0 && (
          <p className="text-xs text-forge-muted font-body">
            No placement options for this item type.
          </p>
        )}
        {isGreatWeapon(item) && (
          <p className="text-[10px] text-forge-muted/70 font-body leading-relaxed">
            {/longbow/i.test(item)
              ? `⚠ Longbows are very tall and may extend beyond the image edges. Use a taller canvas ratio (2:3 or 9:16) for best results.`
              : `⚠ Large weapons like ${item}s may extend beyond the image edges. Use a taller canvas ratio (2:3 or 9:16) for best results, or try "Ceremonial / point down" to keep the full weapon in frame.`
            }
          </p>
        )}
      </div>

      {/* Prompt field — only visible in development mode */}
      {isDev && (
        <div className="flex flex-col gap-1 mt-2 p-3 rounded-lg border border-dashed border-forge-accent/30 bg-forge-accent/5">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-body text-forge-accent font-semibold uppercase tracking-wider">
              Dev: Prompt
            </span>
            <span className="text-[9px] px-1.5 py-0.5 rounded bg-forge-accent/20 text-forge-accent font-body">
              DEV ONLY
            </span>
          </div>
          <textarea
            value={value}
            onChange={(e) => onChange(e.target.value)}
            rows={4}
            className="w-full px-3 py-2 rounded-lg
                       bg-forge-surface border border-forge-border
                       text-forge-text placeholder:text-forge-muted/40
                       font-body text-xs leading-relaxed font-mono
                       focus:outline-none focus:border-forge-accent/60
                       resize-none transition-all"
          />
        </div>
      )}
    </div>
  );
}
