"use client";

import { useCallback, useState } from "react";
import {
  validateApiKey,
  type KeyCheck,
  type KeyStorage,
} from "@/lib/api-key";
import { formatCost, typicalForgeCost } from "@/lib/pricing";

interface ApiKeyPanelProps {
  apiKey: string;
  onSave: (key: string, where: KeyStorage) => void;
  onClear: () => void;
  /** Where the active key is currently kept, for the status line. */
  storage?: KeyStorage | null;
  /** Injectable for tests; defaults to a real validation ping against fal. */
  validate?: (key: string) => Promise<KeyCheck>;
}

export default function ApiKeyPanel({
  apiKey,
  onSave,
  onClear,
  storage = null,
  validate = validateApiKey,
}: ApiKeyPanelProps) {
  const [draft, setDraft] = useState("");
  const [remember, setRemember] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setError("");
      setIsChecking(true);
      try {
        const check = await validate(draft);
        if (check.ok) {
          onSave(draft.trim(), remember ? "device" : "session");
          setDraft("");
        } else {
          setError(check.message);
        }
      } finally {
        setIsChecking(false);
      }
    },
    [draft, onSave, remember, validate]
  );

  if (apiKey) {
    return (
      <div
        className="flex items-center justify-between gap-3 px-4 py-3 rounded-lg
                   bg-forge-surface/60 border border-forge-border"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-forge-accent">🔑</span>
          <span className="text-xs text-forge-muted font-body truncate">
            {storage === "device"
              ? "fal key active — remembered on this device"
              : "fal key active — stays in this tab"}
          </span>
        </div>
        <button
          onClick={onClear}
          className="text-xs font-body text-forge-muted hover:text-forge-danger
                     border border-forge-border hover:border-forge-danger
                     rounded px-3 py-1.5 transition-all shrink-0"
        >
          Clear key
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-3 p-5 rounded-lg bg-forge-surface/60 border border-forge-border"
    >
      <div className="flex flex-col gap-1">
        <label
          htmlFor="fal-key"
          className="font-display text-sm tracking-wider text-forge-accent uppercase"
        >
          Your fal.ai key
        </label>
        <p className="text-xs text-forge-muted font-body">
          Forging runs on your own fal account — about{" "}
          <span className="text-forge-text">
            {formatCost(typicalForgeCost())}
          </span>{" "}
          per picture, billed by fal, never by us. The key stays in this browser
          tab and never reaches our server — every request goes straight from
          here to fal.
        </p>
        <p className="text-xs text-forge-muted/70 font-body">
          We run no server for this. Uploads, analysis, and generation all
          happen in your browser, on your account.
        </p>
      </div>

      <input
        id="fal-key"
        type="password"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder="Paste your fal key"
        autoComplete="off"
        spellCheck={false}
        className="w-full px-3 py-2.5 rounded-lg bg-forge-bg border border-forge-border
                   text-sm text-forge-text font-body placeholder:text-forge-muted/60
                   focus:border-forge-accent/50 focus:outline-none transition-all"
      />

      {error && (
        <p className="text-xs text-forge-danger font-body" role="alert">
          {error}
        </p>
      )}

      <label className="flex items-start gap-2 text-xs text-forge-muted font-body cursor-pointer">
        <input
          type="checkbox"
          checked={remember}
          onChange={(e) => setRemember(e.target.checked)}
          className="mt-0.5 accent-forge-accent cursor-pointer"
        />
        <span>
          Remember on this device
          <span className="block text-forge-muted/60">
            Skips re-pasting every visit. Leave it off on a shared computer.
          </span>
        </span>
      </label>

      <div className="flex items-center justify-between gap-3">
        <a
          href="https://fal.ai/dashboard/keys"
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs font-body text-forge-muted hover:text-forge-accent transition-all underline"
        >
          Get a key from fal
        </a>
        <button
          type="submit"
          disabled={isChecking || !draft.trim()}
          className={`px-4 py-2 rounded-lg text-sm font-body transition-all ${
            isChecking || !draft.trim()
              ? "bg-forge-border text-forge-muted cursor-not-allowed"
              : "bg-forge-accent text-forge-bg font-semibold hover:bg-forge-accent/90"
          }`}
        >
          {isChecking ? "Checking…" : "Save key"}
        </button>
      </div>
    </form>
  );
}
