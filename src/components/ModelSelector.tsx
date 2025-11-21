"use client";

import { AVAILABLE_MODELS, ModelOption } from "@/lib/types";

interface ModelSelectorProps {
  value: ModelOption;
  onChange: (model: ModelOption) => void;
}

export default function ModelSelector({ value, onChange }: ModelSelectorProps) {
  return (
    <div className="flex flex-col gap-3">
      <label className="font-display text-sm tracking-wider text-forge-accent uppercase">
        AI Model
      </label>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {AVAILABLE_MODELS.map((model) => (
          <button
            key={model.id}
            onClick={() => onChange(model.id)}
            className={`
              px-3 py-2.5 rounded-lg text-left transition-all duration-200
              border font-body relative
              ${
                value === model.id
                  ? "border-forge-accent bg-forge-accent/10 text-forge-text"
                  : "border-forge-border bg-forge-surface/50 text-forge-muted hover:border-forge-accent/30"
              }
            `}
          >
            {model.recommended && (
              <span className="absolute -top-2 right-2 text-[9px] px-1.5 py-0.5 rounded-full bg-forge-accent text-forge-bg font-bold tracking-wider uppercase">
                Best
              </span>
            )}
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-semibold">{model.name}</span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                  value === model.id
                    ? "bg-forge-accent/20 text-forge-accent"
                    : "bg-forge-border text-forge-muted"
                }`}
              >
                {model.price}
              </span>
            </div>
            <p className="text-[10px] opacity-70 leading-snug">
              {model.description}
            </p>
          </button>
        ))}
      </div>
    </div>
  );
}
