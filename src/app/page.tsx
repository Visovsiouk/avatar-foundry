"use client";

import { useState, useCallback } from "react";
import { v4 as uuidv4 } from "uuid";
import ImageUploader from "@/components/ImageUploader";
import PromptInput from "@/components/PromptInput";
import AspectRatioSelector, { suggestAspectRatio } from "@/components/AspectRatioSelector";
import ModelSelector from "@/components/ModelSelector";
import Gallery from "@/components/Gallery";
import ResultModal from "@/components/ResultModal";
import { GenerationResult, ModelOption, GripTarget, AspectRatio } from "@/lib/types";
import { detectAspectRatio, getItemTypeOptions, categoryLabel, gripArrow } from "@/lib/page-utils";

export default function Home() {
  const [characterUrl, setCharacterUrl] = useState("");
  const [characterPreview, setCharacterPreview] = useState("");
  const [equipmentUrl, setEquipmentUrl] = useState("");
  const [equipmentPreview, setEquipmentPreview] = useState("");

  const [prompt, setPrompt] = useState("");
  const [itemType, setItemType] = useState("");
  const [category, setCategory] = useState("held-weapon");
  const [gripQuadrant, setGripQuadrant] = useState("bottom-left");
  const [gripTarget, setGripTarget] = useState<GripTarget>("bottom-left");
  const [equipmentDescription, setEquipmentDescription] = useState("");
  const [isDescribing, setIsDescribing] = useState(false);
  const [model, setModel] = useState<ModelOption>("flux2-pro-edit");
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("1:1");
  const [suggestedRatio, setSuggestedRatio] = useState<AspectRatio>("1:1");
  const [characterRatio, setCharacterRatio] = useState<AspectRatio>("1:1");
  const [mirrorCharacter, setMirrorCharacter] = useState(false);
  const [poseRef, setPoseRef] = useState("");
  const [characterFraming, setCharacterFraming] = useState("upper-body");
  const [isAnalyzingCharacter, setIsAnalyzingCharacter] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState("");

  const [results, setResults] = useState<GenerationResult[]>([]);
  const [latestResult, setLatestResult] = useState<string>("");
  const [selectedResult, setSelectedResult] =
    useState<GenerationResult | null>(null);

  // Shared reset for equipment-related state
  const resetEquipmentState = useCallback(() => {
    setItemType("");
    setCategory("held-weapon");
    setGripQuadrant("bottom-left");
    setEquipmentDescription("");
    setPrompt("");
    setMirrorCharacter(false);
    setPoseRef("");
  }, []);

  const autoDescribe = useCallback(async (imageUrl: string) => {
    setIsDescribing(true);
    try {
      const res = await fetch("/api/describe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageUrl }),
      });
      const data = await res.json();
      if (res.ok) {
        if (data.itemType) setItemType(data.itemType);
        if (data.category) setCategory(data.category);
        if (data.gripQuadrant) setGripQuadrant(data.gripQuadrant);
        if (data.description) setEquipmentDescription(data.description);
        // Auto-suggest aspect ratio: weapon-specific overrides character default
        if (data.itemType && data.category) {
          const weaponSuggestion = suggestAspectRatio(data.itemType, data.category);
          // If weapon has a specific preference, use it; otherwise keep character ratio
          const suggested = weaponSuggestion !== "1:1" ? weaponSuggestion : characterRatio;
          setSuggestedRatio(suggested);
        }
      } else {
        console.error("[Describe] API error:", data.error);
        setError("Equipment analysis failed. You can still set the type manually.");
      }
    } catch (err) {
      console.error("[Describe] Request failed:", err);
      setError("Equipment analysis failed. You can still set the type manually.");
    } finally {
      setIsDescribing(false);
    }
  }, [characterRatio]);

  const analyzeCharacter = useCallback(async (imageUrl: string) => {
    setIsAnalyzingCharacter(true);
    try {
      const res = await fetch("/api/analyze-character", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageUrl }),
      });
      const data = await res.json();
      if (res.ok && data.framing) {
        setCharacterFraming(data.framing);
        console.log(`[Character] Framing detected: ${data.framing}`);
      } else {
        console.error("[Character] API error:", data.error);
      }
    } catch (err) {
      console.error("[Character] Analysis failed:", err);
    } finally {
      setIsAnalyzingCharacter(false);
    }
  }, []);

  const handleCharacterUploaded = useCallback(
    (url: string, preview: string) => {
      setCharacterUrl(url);
      setCharacterPreview(preview);
      analyzeCharacter(url);
      // Detect character image proportions for default canvas size
      const img = new Image();
      img.onload = () => {
        const detected = detectAspectRatio(img.naturalWidth, img.naturalHeight);
        setCharacterRatio(detected);
        setSuggestedRatio(detected);
        setAspectRatio(detected);
        console.log(`[Character] Detected ratio: ${detected} (${img.naturalWidth}x${img.naturalHeight})`);
      };
      img.src = preview;
    },
    [analyzeCharacter]
  );

  const handleEquipmentUploaded = useCallback(
    (url: string, preview: string) => {
      setEquipmentUrl(url);
      setEquipmentPreview(preview);
      resetEquipmentState();
      setSuggestedRatio(characterRatio);
      setAspectRatio(characterRatio);
      autoDescribe(url);
    },
    [autoDescribe, characterRatio, resetEquipmentState]
  );

  const handleGenerate = useCallback(async () => {
    if (!characterUrl || !prompt) {
      setError("Please upload a character image and enter a prompt.");
      return;
    }

    setError("");
    setIsGenerating(true);
    setLatestResult("");

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          characterImageUrl: characterUrl,
          equipmentImageUrl: equipmentUrl || undefined,
          prompt,
          model,
          equipmentDescription: equipmentDescription || undefined,
          category,
          gripQuadrant,
          gripTarget,
          aspectRatio,
          mirrorCharacter,
          poseRef,
          characterFraming,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Generation failed");
      }

      const newResult: GenerationResult = {
        id: uuidv4(),
        characterImageUrl: characterPreview || characterUrl,
        equipmentImageUrl: equipmentPreview || equipmentUrl || undefined,
        resultImageUrl: data.imageUrl,
        prompt,
        model: data.model,
        createdAt: new Date(),
      };

      setLatestResult(data.imageUrl);
      setResults((prev) => [newResult, ...prev]);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Something went wrong";
      setError(message);
    } finally {
      setIsGenerating(false);
    }
  }, [
    characterUrl, characterPreview, equipmentUrl, equipmentPreview,
    prompt, equipmentDescription, category, gripQuadrant, gripTarget, aspectRatio, mirrorCharacter, poseRef, characterFraming, model,
  ]);

  const handleReuse = useCallback((result: GenerationResult) => {
    setCharacterUrl(result.resultImageUrl);
    setCharacterPreview(result.resultImageUrl);
    setEquipmentUrl("");
    setEquipmentPreview("");
    resetEquipmentState();
    setSuggestedRatio(characterRatio);
    setAspectRatio(characterRatio);
    setLatestResult("");
  }, [resetEquipmentState, characterRatio]);

  return (
    <main className="min-h-screen">
      <header className="border-b border-forge-border/50 bg-forge-bg/80 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-forge-accent to-forge-accent-dim flex items-center justify-center text-forge-bg font-bold text-lg">
              ⚒
            </div>
            <div>
              <h1 className="font-display text-lg tracking-wider text-forge-text">
                Character Forge
              </h1>
              <p className="text-[10px] text-forge-muted font-body tracking-wider uppercase">
                AI Equipment Integration
              </p>
            </div>
          </div>
          <span className="text-xs text-forge-muted/40 font-body hidden sm:block">
            Powered by FLUX on fal.ai
          </span>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-6 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-8">
          <div className="flex flex-col gap-6">
            {/* Image uploads */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <ImageUploader
                label="Character"
                sublabel="Your base character artwork (image 1)"
                icon="🧙"
                required
                previewUrl={characterPreview}
                onImageUploaded={handleCharacterUploaded}
                onClear={() => {
                  setCharacterUrl("");
                  setCharacterPreview("");
                  setCharacterFraming("upper-body");
                }}
              />
              <ImageUploader
                label="Equipment"
                sublabel="Weapon, armor, or item (image 2)"
                icon="⚔️"
                required
                previewUrl={equipmentPreview}
                onImageUploaded={handleEquipmentUploaded}
                onClear={() => {
                  setEquipmentUrl("");
                  setEquipmentPreview("");
                  resetEquipmentState();
                }}
              />
            </div>

            {/* Character framing indicator */}
            {characterUrl && (
              <div className="flex items-center gap-2 text-xs font-body">
                {isAnalyzingCharacter ? (
                  <span className="flex items-center gap-2 text-forge-muted">
                    <span className="w-3 h-3 border border-forge-accent border-t-transparent rounded-full animate-spin" />
                    Analyzing character...
                  </span>
                ) : (
                  <span className="px-2 py-1 rounded-full bg-forge-surface text-forge-muted border border-forge-border">
                    📐 {characterFraming}
                  </span>
                )}
              </div>
            )}

            {/* AI analysis */}
            {(equipmentUrl || equipmentDescription) && (
              <div className="flex flex-col gap-3 animate-fade-in p-4 rounded-lg border border-forge-border/50 bg-forge-surface/30">
                <div className="flex items-center justify-between">
                  <label className="font-display text-sm tracking-wider text-forge-accent uppercase">
                    AI Analysis
                  </label>
                  {isDescribing && (
                    <span className="flex items-center gap-2 text-xs text-forge-muted font-body">
                      <span className="w-3 h-3 border border-forge-accent border-t-transparent rounded-full animate-spin" />
                      Analyzing...
                    </span>
                  )}
                </div>

                {!isDescribing && itemType && (
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Item type dropdown */}
                    <select
                      value={itemType}
                      onChange={(e) => {
                        setItemType(e.target.value);
                        setPrompt("");
                        const weaponSuggestion = suggestAspectRatio(e.target.value, category);
                        setSuggestedRatio(weaponSuggestion !== "1:1" ? weaponSuggestion : characterRatio);
                      }}
                      className="text-xs px-2 py-1 rounded-full bg-forge-accent/15 text-forge-accent font-body font-semibold border border-forge-accent/30 appearance-none cursor-pointer hover:bg-forge-accent/25 transition-all focus:outline-none focus:ring-1 focus:ring-forge-accent/40 pr-6"
                      style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='8' viewBox='0 0 8 8'%3E%3Cpath fill='%23d4a847' d='M0 2l4 4 4-4z'/%3E%3C/svg%3E")`, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 6px center' }}
                    >
                      {getItemTypeOptions(category).map((opt) => (
                        <option key={opt} value={opt} className="bg-forge-bg text-forge-text">
                          {opt}
                        </option>
                      ))}
                      {/* Include current value if not in list */}
                      {!getItemTypeOptions(category).includes(itemType) && (
                        <option value={itemType} className="bg-forge-bg text-forge-text">
                          {itemType}
                        </option>
                      )}
                    </select>

                    {/* Category dropdown */}
                    <select
                      value={category}
                      onChange={(e) => {
                        const newCat = e.target.value;
                        setCategory(newCat);
                        setPrompt("");
                        const options = getItemTypeOptions(newCat);
                        if (options.length > 0 && !options.includes(itemType)) {
                          setItemType(options[0]);
                        }
                        const newItem = options.includes(itemType) ? itemType : (options[0] || itemType);
                        const weaponSuggestion = suggestAspectRatio(newItem, newCat);
                        setSuggestedRatio(weaponSuggestion !== "1:1" ? weaponSuggestion : characterRatio);
                      }}
                      className="text-xs px-2 py-1 rounded-full bg-forge-surface text-forge-muted font-body border border-forge-border appearance-none cursor-pointer hover:border-forge-accent/40 transition-all focus:outline-none focus:ring-1 focus:ring-forge-accent/40 pr-6"
                      style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='8' viewBox='0 0 8 8'%3E%3Cpath fill='%239ca3af' d='M0 2l4 4 4-4z'/%3E%3C/svg%3E")`, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 6px center' }}
                    >
                      <option value="held-weapon" className="bg-forge-bg text-forge-text">Held Weapon</option>
                      <option value="shield" className="bg-forge-bg text-forge-text">Shield</option>
                      <option value="worn-head" className="bg-forge-bg text-forge-text">Head Armor</option>
                      <option value="worn-body" className="bg-forge-bg text-forge-text">Body Armor</option>
                      <option value="worn-hands" className="bg-forge-bg text-forge-text">Hand Armor</option>
                      <option value="worn-feet" className="bg-forge-bg text-forge-text">Foot Armor</option>
                      <option value="accessory" className="bg-forge-bg text-forge-text">Accessory</option>
                    </select>

                    {category === "held-weapon" && (
                      <span className="text-xs px-2 py-1 rounded-full bg-forge-surface text-forge-muted font-body border border-forge-border">
                        hilt {gripArrow(gripQuadrant)}
                      </span>
                    )}
                    <span className="text-[10px] text-forge-success font-body">
                      {category === "held-weapon"
                        ? "✓ Auto-orient enabled"
                        : category === "shield"
                        ? "✓ Arm-side orient"
                        : "✓ No orient needed"}
                    </span>
                  </div>
                )}

                <textarea
                  value={equipmentDescription}
                  onChange={(e) => setEquipmentDescription(e.target.value)}
                  placeholder="AI will auto-describe..."
                  rows={2}
                  className={`w-full px-3 py-2 rounded-lg
                             bg-forge-surface border border-forge-border
                             text-forge-text placeholder:text-forge-muted/40
                             font-body text-xs leading-relaxed
                             focus:outline-none focus:border-forge-accent/60
                             resize-none transition-all
                             ${isDescribing ? "opacity-60" : ""}`}
                />
              </div>
            )}

            {/* Equipment Placement — only when both images are uploaded and analysis is done */}
            {characterUrl && equipmentUrl && !isDescribing && itemType && (
              <PromptInput
                value={prompt}
                onChange={setPrompt}
                onGripTargetChange={setGripTarget}
                onMirrorChange={setMirrorCharacter}
                onPoseRefChange={setPoseRef}
                itemType={itemType}
                itemCategory={category}
              />
            )}

            {/* Aspect ratio — show only after equipment analysis is done, or when character-only (no equipment) and prompt is ready */}
            {characterUrl && (!equipmentUrl ? !!prompt : (!isDescribing && !!itemType)) && (
              <AspectRatioSelector
                value={aspectRatio}
                onChange={setAspectRatio}
                suggestedRatio={suggestedRatio}
              />
            )}

            {/* Model selector — same visibility as aspect ratio */}
            {characterUrl && (!equipmentUrl ? !!prompt : (!isDescribing && !!itemType)) && (
              <ModelSelector value={model} onChange={setModel} />
            )}

            {/* Error */}
            {error && (
              <div className="px-4 py-3 rounded-lg bg-forge-danger/10 border border-forge-danger/30 text-forge-danger text-sm font-body animate-fade-in">
                {error}
              </div>
            )}

            {/* Generate — show only when ready */}
            {characterUrl && (!equipmentUrl ? !!prompt : (!isDescribing && !!itemType)) && (
            <button
              onClick={handleGenerate}
              disabled={isGenerating || !characterUrl || !prompt}
              className={`
                w-full py-4 rounded-lg font-display text-sm tracking-widest uppercase
                transition-all duration-300 relative overflow-hidden
                ${
                  isGenerating
                    ? "bg-forge-accent/20 text-forge-accent cursor-wait"
                    : !characterUrl || !prompt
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
              ) : (
                "⚒ Forge Equipment"
              )}
              {isGenerating && <div className="absolute inset-0 shimmer" />}
            </button>
            )}
          </div>

          {/* Right: Result + Tips */}
          <div className="flex flex-col gap-4">
            <h2 className="font-display text-sm tracking-wider text-forge-accent uppercase">
              Latest Result
            </h2>
            {latestResult ? (
              <div className="rounded-lg overflow-hidden border border-forge-border bg-forge-surface animate-slide-up">
                <img src={latestResult} alt="Result" className="w-full aspect-square object-contain bg-black/20" />
                <div className="p-4 border-t border-forge-border flex gap-2">
                  <a href={latestResult} target="_blank" rel="noopener noreferrer" download
                    className="flex-1 px-4 py-2 rounded-lg text-center text-xs font-body bg-forge-accent text-forge-bg font-semibold hover:bg-forge-accent/90 transition-all">
                    ⬇ Download
                  </a>
                  <button onClick={() => results[0] && setSelectedResult(results[0])}
                    className="flex-1 px-4 py-2 rounded-lg text-center text-xs font-body border border-forge-border text-forge-muted hover:border-forge-accent/40 hover:text-forge-accent transition-all">
                    🔍 Details
                  </button>
                  <button onClick={() => results[0] && handleReuse(results[0])}
                    className="flex-1 px-4 py-2 rounded-lg text-center text-xs font-body border border-forge-border text-forge-muted hover:border-forge-accent/40 hover:text-forge-accent transition-all">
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
                    <p className="text-xs text-forge-muted/50 font-body">10–30 seconds</p>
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
            {/* Tips */}
            <div className="rounded-lg border border-forge-border/50 bg-forge-surface/30 p-4 flex flex-col gap-3">
              <h3 className="font-display text-xs tracking-wider text-forge-accent uppercase">
                💡 Tips
              </h3>
              <ul className="flex flex-col gap-2">
                {[
                  { icon: "🎲", text: "This is like D&D — sometimes you roll a 1. But you're playing with loaded dice." },
                  { icon: "🛡️", text: "Sword + shield? Add the shield first, then re-forge with the sword." },
                ].map((tip, i) => (
                  <li key={i} className="flex items-start gap-2 text-[11px] text-forge-muted font-body leading-relaxed">
                    <span className="shrink-0 mt-px">{tip.icon}</span>
                    <span>{tip.text}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Gallery */}
        <section className="mt-12 pt-8 border-t border-forge-border/30">
          <div className="flex items-center justify-between mb-6">
            <h2 className="font-display text-sm tracking-wider text-forge-accent uppercase">Past Creations</h2>
            {results.length > 0 && (
              <span className="text-xs text-forge-muted font-body">
                {results.length} generation{results.length !== 1 ? "s" : ""}
              </span>
            )}
          </div>
          <Gallery results={results} onSelect={setSelectedResult} />
        </section>
      </div>

      <ResultModal
        result={selectedResult}
        onClose={() => setSelectedResult(null)}
        onReuse={handleReuse}
      />
    </main>
  );
}
