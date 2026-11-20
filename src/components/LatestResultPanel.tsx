"use client";

const TIPS = [
  {
    icon: "🎲",
    text: "This is like D&D — sometimes you roll a 1. But you're playing with loaded dice.",
  },
  {
    icon: "🛡️",
    text: "Sword + shield? Add the shield first, then re-forge with the sword.",
  },
];

interface LatestResultPanelProps {
  /** The full-size image on fal. Empty before the first forge of a session. */
  imageUrl: string;
  isGenerating: boolean;
  /** Absent until there is a saved record to open or re-forge from. */
  onDetails?: () => void;
  onReuse?: () => void;
}

export default function LatestResultPanel({
  imageUrl,
  isGenerating,
  onDetails,
  onReuse,
}: LatestResultPanelProps) {
  return (
    <div className="flex flex-col gap-4">
      <h2 className="font-display text-sm tracking-wider text-forge-accent uppercase">
        Latest Result
      </h2>

      {imageUrl ? (
        <div className="rounded-lg overflow-hidden border border-forge-border bg-forge-surface animate-slide-up">
          <img
            src={imageUrl}
            alt="Result"
            className="w-full aspect-square object-contain bg-black/20"
          />
          <div className="p-4 border-t border-forge-border flex gap-2">
            <a
              href={imageUrl}
              target="_blank"
              rel="noopener noreferrer"
              download
              className="flex-1 px-4 py-2 rounded-lg text-center text-xs font-body bg-forge-accent text-forge-bg font-semibold hover:bg-forge-accent/90 transition-all"
            >
              ⬇ Download
            </a>
            <button
              onClick={onDetails}
              className="flex-1 px-4 py-2 rounded-lg text-center text-xs font-body border border-forge-border text-forge-muted hover:border-forge-accent/40 hover:text-forge-accent transition-all"
            >
              🔍 Details
            </button>
            <button
              onClick={onReuse}
              className="flex-1 px-4 py-2 rounded-lg text-center text-xs font-body border border-forge-border text-forge-muted hover:border-forge-accent/40 hover:text-forge-accent transition-all"
            >
              ↻ Re-forge
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-forge-border/50 bg-forge-surface/30 aspect-square flex flex-col items-center justify-center gap-3">
          {isGenerating ? (
            <>
              <div className="relative">
                <div className="w-16 h-16 border-2 border-forge-accent/30 rounded-full" />
                <div className="absolute inset-0 w-16 h-16 border-2 border-forge-accent border-t-transparent rounded-full animate-spin" />
              </div>
              <p className="text-sm text-forge-muted font-body">Forging...</p>
              <p className="text-xs text-forge-muted/50 font-body">
                10–30 seconds
              </p>
            </>
          ) : (
            <>
              <div className="text-5xl opacity-20">⚒</div>
              <p className="text-sm text-forge-muted/50 font-body text-center px-8">
                Upload, prompt, and forge
              </p>
            </>
          )}
        </div>
      )}

      <div className="rounded-lg border border-forge-border/50 bg-forge-surface/30 p-4 flex flex-col gap-3">
        <h3 className="font-display text-xs tracking-wider text-forge-accent uppercase">
          💡 Tips
        </h3>
        <ul className="flex flex-col gap-2">
          {TIPS.map((tip) => (
            <li
              key={tip.icon}
              className="flex items-start gap-2 text-[11px] text-forge-muted font-body leading-relaxed"
            >
              <span className="shrink-0 mt-px">{tip.icon}</span>
              <span>{tip.text}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
