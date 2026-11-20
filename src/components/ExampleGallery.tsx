"use client";

import { FORGE_EXAMPLES } from "@/lib/examples";

/**
 * Before-and-after sets on the landing page.
 *
 * Renders nothing when there are no examples, which is the correct behaviour
 * rather than a placeholder: an empty frame or a broken image says less than
 * silence does.
 */
export default function ExampleGallery() {
  if (FORGE_EXAMPLES.length === 0) return null;

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-sm tracking-wider text-forge-accent uppercase">
          What it does
        </h2>
        <p className="text-xs text-forge-muted font-body">
          A character, an item, and the result — no account needed to look.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {FORGE_EXAMPLES.map((example) => (
          <figure
            key={example.id}
            className="rounded-lg border border-forge-border/50 bg-forge-surface/30 overflow-hidden"
          >
            <div className="flex items-stretch">
              {/* The two inputs, stacked small — they are context, not the
                  point. The result gets the space. */}
              <div className="flex flex-col w-1/3 shrink-0 border-r border-forge-border/50">
                <img
                  src={example.characterImage}
                  alt="Character before forging"
                  className="w-full aspect-square object-cover"
                />
                <img
                  src={example.equipmentImage}
                  alt={`The ${example.placement.toLowerCase()} item`}
                  className="w-full aspect-square object-contain bg-black/20 border-t border-forge-border/50"
                />
              </div>
              <img
                src={example.resultImage}
                alt={`Result: ${example.caption}`}
                className="flex-1 aspect-square object-cover"
              />
            </div>
            <figcaption className="p-3 flex items-center justify-between gap-3 border-t border-forge-border/50">
              <span className="text-[11px] text-forge-muted font-body">
                {example.caption}
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-forge-surface text-forge-muted font-body border border-forge-border shrink-0">
                {example.placement}
              </span>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
