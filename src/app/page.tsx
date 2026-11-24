"use client";

import { useState, useCallback } from "react";
import AppHeader from "@/components/AppHeader";
import ApiKeyPanel from "@/components/ApiKeyPanel";
import ImageUploader from "@/components/ImageUploader";
import EquipmentAnalysis from "@/components/EquipmentAnalysis";
import PromptInput from "@/components/PromptInput";
import AspectRatioSelector, {
  suggestAspectRatio,
} from "@/components/AspectRatioSelector";
import ModelSelector from "@/components/ModelSelector";
import ErrorBanner from "@/components/ErrorBanner";
import ForgeButton from "@/components/ForgeButton";
import LatestResultPanel from "@/components/LatestResultPanel";
import GallerySection from "@/components/GallerySection";
import ExampleGallery from "@/components/ExampleGallery";
import SampleImagesButton from "@/components/SampleImagesButton";
import ResultModal from "@/components/ResultModal";
import { useFalKey } from "@/hooks/useFalKey";
import { useGallery } from "@/hooks/useGallery";
import { useCharacterUpload } from "@/hooks/useCharacterUpload";
import { useEquipmentAnalysis } from "@/hooks/useEquipmentAnalysis";
import { useForgeCost } from "@/hooks/useForgeCost";
import {
  GenerationResult,
  ModelOption,
  GripTarget,
  AspectRatio,
} from "@/lib/types";
import { forge, fetchImageBlob, ForgeError } from "@/lib/forge";
import { describeError } from "@/lib/errors";
import { checkResult, type ResultIssue } from "@/lib/self-check";
import { makeThumbnail } from "@/lib/canvas-ops";
import type { StoredGeneration } from "@/lib/gallery-store";

export default function Home() {
  const key = useFalKey();
  const gallery = useGallery();

  // ── Forge settings ──
  const [prompt, setPrompt] = useState("");
  const [gripTarget, setGripTarget] = useState<GripTarget>("bottom-left");
  const [mirrorCharacter, setMirrorCharacter] = useState(false);
  const [poseRef, setPoseRef] = useState("");
  const [model, setModel] = useState<ModelOption>("flux2-pro-edit");
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("1:1");
  const [suggestedRatio, setSuggestedRatio] = useState<AspectRatio>("1:1");

  // ── Run ──
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState("");
  /** Generated but uncorrectable — offered, never shown as the result. */
  const [recoveredImage, setRecoveredImage] = useState("");
  const [latestResult, setLatestResult] = useState("");
  /** What inspecting the finished image turned up — shown as a warning beside
   * the result, never as a reason to withhold it. */
  const [resultIssues, setResultIssues] = useState<ResultIssue[]>([]);
  const [selectedResult, setSelectedResult] =
    useState<GenerationResult | null>(null);

  // Bundled sample images, handed to the uploaders so they travel the same
  // path as anything a user picks themselves.
  const [sampleCharacter, setSampleCharacter] = useState<File | null>(null);
  const [sampleEquipment, setSampleEquipment] = useState<File | null>(null);

  const adoptRatio = useCallback((ratio: AspectRatio) => {
    setSuggestedRatio(ratio);
    setAspectRatio(ratio);
  }, []);

  const character = useCharacterUpload({
    client: key.client,
    onRatioDetected: adoptRatio,
  });

  /**
   * A weapon-specific ratio wins; otherwise keep the character's own shape.
   * This lives in the page because it is the one decision that needs both
   * halves — neither hook can make it alone.
   */
  const handleItemChanged = useCallback(
    (itemType: string, category: string) => {
      // The chosen placement template may not exist for the new item.
      setPrompt("");
      const weaponSuggestion = suggestAspectRatio(itemType, category);
      setSuggestedRatio(
        weaponSuggestion !== "1:1" ? weaponSuggestion : character.ratio
      );
    },
    [character.ratio]
  );

  const equipment = useEquipmentAnalysis({
    client: key.client,
    onItemChanged: handleItemChanged,
    onError: setError,
  });

  const resetPlacement = useCallback(() => {
    setPrompt("");
    setMirrorCharacter(false);
    setPoseRef("");
  }, []);

  const handleEquipmentUploaded = useCallback(
    (url: string, preview: string, file: File) => {
      resetPlacement();
      adoptRatio(character.ratio);
      equipment.accept(url, preview, file);
    },
    [adoptRatio, character.ratio, equipment, resetPlacement]
  );

  const handleGenerate = useCallback(async () => {
    if (!character.url || !prompt) {
      setError("Please upload a character image and enter a prompt.");
      return;
    }
    if (!key.client) {
      setError("Add your fal key before forging.");
      return;
    }

    setError("");
    setRecoveredImage("");
    setResultIssues([]);
    setIsGenerating(true);
    setLatestResult("");

    const params = {
      prompt,
      model,
      itemType: equipment.itemType,
      category: equipment.category,
      gripQuadrant: equipment.gripQuadrant,
      weapon: equipment.weapon,
      axis: equipment.axis,
      gripTarget,
      aspectRatio,
      mirrorCharacter,
      poseRef,
      characterFraming: character.framing,
      equipmentDescription: equipment.description,
    };

    try {
      const outcome = await forge(
        {
          characterImageUrl: character.url,
          equipmentImageUrl: equipment.url || undefined,
          ...params,
        },
        {
          client: key.client,
          fetchImage: fetchImageBlob,
          onProgress: (message) => console.log("[Forge]", message),
          checkResult: (url, item) => checkResult(key.client!, url, item),
        }
      );

      setResultIssues(outcome.check.issues);

      // The gallery renders from this, so it is made before the record is
      // saved rather than lazily afterwards. An empty blob falls the grid back
      // to the remote URL, which beats losing the entry.
      let resultThumb = new Blob([], { type: "image/webp" });
      try {
        resultThumb = await makeThumbnail(
          await fetchImageBlob(outcome.imageUrl)
        );
      } catch (err) {
        console.error("[Gallery] Could not thumbnail the result:", err);
      }

      gallery.add({
        id: crypto.randomUUID(),
        createdAt: new Date(),
        requestId: outcome.requestId,
        modelEndpoint: outcome.modelEndpoint,
        resultImageUrl: outcome.imageUrl,
        // The fal URLs, not the blob: previews — those die on reload.
        characterImageUrl: character.url,
        equipmentImageUrl: equipment.url || undefined,
        fullPrompt: outcome.fullPrompt,
        params,
        resultThumb,
        characterThumb: character.thumbnail ?? undefined,
        equipmentThumb: equipment.thumbnail ?? undefined,
      } satisfies StoredGeneration);

      setLatestResult(outcome.imageUrl);
    } catch (err: unknown) {
      // `err.message` alone used to swallow the most actionable failures there
      // are: a fal error carries its reason in `body.detail`, not `message`, so
      // an exhausted balance or a locked account reached the user as a blank
      // banner. `describeError` digs that out.
      console.error("[Forge] Generation failed:", err);
      setError(describeError(err));
      // A forge that failed *after* the model ran still produced pixels the
      // user paid for. Offer them rather than dropping them on the floor.
      if (err instanceof ForgeError && err.recoveredImageUrl) {
        setRecoveredImage(err.recoveredImageUrl);
      }
    } finally {
      setIsGenerating(false);
    }
  }, [
    character.url, character.framing, character.thumbnail, equipment, gallery,
    key.client, prompt, gripTarget, aspectRatio, mirrorCharacter, poseRef, model,
  ]);

  const handleExport = useCallback(async () => {
    setError("");
    try {
      const { degradedCount } = await gallery.exportAll();
      if (degradedCount > 0) {
        const one = degradedCount === 1;
        setError(
          `${degradedCount} full-size image${one ? "" : "s"} could not be ` +
            `downloaded — the export has ${
              one ? "a thumbnail" : "thumbnails"
            } and the full settings instead.`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not build the export."
      );
    }
  }, [gallery]);

  const handleReuse = useCallback(
    (result: GenerationResult) => {
      character.useAsCharacter(result.resultImageUrl);
      equipment.clear();
      resetPlacement();
      adoptRatio(character.ratio);
      setLatestResult("");
    },
    [adoptRatio, character, equipment, resetPlacement]
  );

  const forgeCost = useForgeCost({
    model,
    aspectRatio,
    characterSize: character.size,
    equipmentSize: equipment.size,
    poseRef,
    characterFraming: character.framing,
  });

  // Character is uploaded and its equipment (if any) has finished analysis.
  const analysisDone = !equipment.isAnalyzing && !!equipment.itemType;
  const isReady =
    !!character.url && (!equipment.url ? !!prompt : analysisDone);
  const showPlacement = !!character.url && !!equipment.url && analysisDone;
  const latest = gallery.results[0];

  return (
    <main className="min-h-screen">
      <AppHeader />

      <div className="max-w-6xl mx-auto px-6 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-8">
          <div className="flex flex-col gap-6">
            {/* fal key — forging runs on the user's own account */}
            <ApiKeyPanel
              apiKey={key.apiKey}
              storage={key.storage}
              onSave={key.save}
              onClear={key.clear}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <ImageUploader
                label="Character"
                sublabel="Your base character artwork (image 1)"
                icon="🧙"
                required
                previewUrl={character.preview}
                upload={key.upload}
                onUploadError={setError}
                onImageUploaded={character.accept}
                onClear={character.clear}
                pendingFile={sampleCharacter}
                onPendingConsumed={() => setSampleCharacter(null)}
              />
              <ImageUploader
                label="Equipment"
                sublabel="Weapon, armor, or item (image 2)"
                icon="⚔️"
                required
                previewUrl={equipment.preview}
                upload={key.upload}
                onUploadError={setError}
                onImageUploaded={handleEquipmentUploaded}
                onClear={() => {
                  equipment.clear();
                  resetPlacement();
                }}
                pendingFile={sampleEquipment}
                onPendingConsumed={() => setSampleEquipment(null)}
              />
            </div>

            <SampleImagesButton
              hasKey={!!key.apiKey}
              onError={setError}
              onLoaded={({ character: c, equipment: e }) => {
                setSampleCharacter(c);
                setSampleEquipment(e);
              }}
            />

            {character.url && (
              <div className="flex items-center gap-2 text-xs font-body">
                {character.isAnalyzing ? (
                  <span className="flex items-center gap-2 text-forge-muted">
                    <span className="w-3 h-3 border border-forge-accent border-t-transparent rounded-full animate-spin" />
                    Analyzing character...
                  </span>
                ) : (
                  <span className="px-2 py-1 rounded-full bg-forge-surface text-forge-muted border border-forge-border">
                    📐 {character.framing}
                  </span>
                )}
              </div>
            )}

            {(equipment.url || equipment.description) && (
              <EquipmentAnalysis
                itemType={equipment.itemType}
                category={equipment.category}
                gripQuadrant={equipment.gripQuadrant}
                description={equipment.description}
                weapon={equipment.weapon}
                isAnalyzing={equipment.isAnalyzing}
                onItemTypeChange={equipment.changeItemType}
                onCategoryChange={equipment.changeCategory}
                onGripQuadrantChange={equipment.setGripQuadrant}
                onWeaponChange={equipment.setWeapon}
                onDescriptionChange={equipment.setDescription}
              />
            )}

            {showPlacement && (
              <PromptInput
                value={prompt}
                onChange={setPrompt}
                onGripTargetChange={setGripTarget}
                onMirrorChange={setMirrorCharacter}
                onPoseRefChange={setPoseRef}
                itemType={equipment.itemType}
                itemCategory={equipment.category}
                weapon={equipment.weapon}
              />
            )}

            {isReady && (
              <>
                <AspectRatioSelector
                  value={aspectRatio}
                  onChange={setAspectRatio}
                  suggestedRatio={suggestedRatio}
                />
                <ModelSelector value={model} onChange={setModel} />
              </>
            )}

            <ErrorBanner message={error} recoveredImageUrl={recoveredImage} />

            {isReady && (
              <ForgeButton
                onForge={handleGenerate}
                isGenerating={isGenerating}
                canForge={!!character.url && !!prompt && !!key.apiKey}
                hasKey={!!key.apiKey}
                cost={forgeCost}
              />
            )}
          </div>

          <LatestResultPanel
            imageUrl={latestResult}
            isGenerating={isGenerating}
            issues={resultIssues}
            onDetails={latest ? () => setSelectedResult(latest) : undefined}
            onReuse={latest ? () => handleReuse(latest) : undefined}
          />
        </div>

        {/* Examples sit below the tool for a returning user, but they are the
            whole pitch for a first-time one — and they need no key to look at. */}
        <div className="mt-12">
          <ExampleGallery />
        </div>

        <GallerySection
          results={gallery.results}
          isExporting={gallery.isExporting}
          onSelect={setSelectedResult}
          onExport={handleExport}
        />
      </div>

      <ResultModal
        result={selectedResult}
        onClose={() => setSelectedResult(null)}
        onReuse={handleReuse}
      />
    </main>
  );
}
