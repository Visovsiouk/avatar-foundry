"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useFalKey } from "@/hooks/useFalKey";
import { createBrowserFalClient } from "@/lib/fal-browser";
import { forge, fetchImageBlob } from "@/lib/forge";
import { describeEquipment, analyzeCharacterFraming } from "@/lib/analysis";
import { resolveTemplates } from "@/lib/equipment";
import { downloadBlob } from "@/lib/gallery-export";
import { describeError } from "@/lib/errors";
import { checkResult } from "@/lib/self-check";
import { AVAILABLE_MODELS, type ItemCategory, type ModelOption } from "@/lib/types";
import {
  CHARACTER_FIXTURES,
  WEAPON_FIXTURES,
  caseKey,
  charactersFor,
  isItemTypeMismatch,
  type CaseResult,
  type WeaponAnalysis,
} from "@/lib/eval-matrix";
import { buildEvalExport, type EvalReport } from "./export";

/**
 * The generation eval harness — dev only.
 *
 * It drives `lib/forge.ts` and `lib/equipment.ts` directly rather than
 * reimplementing the pipeline, so what it measures is what ships. A harness
 * with its own copy of the template filtering would happily pass while the
 * app was broken.
 *
 * Runs cost real money on the user's own key, which is why the model defaults
 * to the cheap one and the grid is previewed with a cost estimate before
 * anything is sent.
 */

const isDev = process.env.NODE_ENV === "development";

/** Enough to keep fal busy without tripping rate limits on a personal key. */
const CONCURRENCY = 3;

interface Prepared {
  url: string;
  blob: Blob;
}

/** Fetches a bundled fixture and puts it on the user's fal storage. */
async function prepare(
  path: string,
  upload: (blob: Blob) => Promise<string>
): Promise<Prepared> {
  const blob = await fetchImageBlob(path);
  return { url: await upload(blob), blob };
}

const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

/** Runs tasks `CONCURRENCY` at a time, preserving nothing but completion. */
async function pool<T>(tasks: (() => Promise<T>)[], width: number) {
  let next = 0;
  const workers = Array.from({ length: Math.min(width, tasks.length) }, async () => {
    while (next < tasks.length) {
      const index = next++;
      await tasks[index]();
    }
  });
  await Promise.all(workers);
}

export default function EvalPage() {
  const saved = useFalKey();

  /**
   * In development the key can come from `FAL_KEY` in `.env.local` (wired
   * through in `next.config.js`), so a run does not start with pasting a key.
   * A key saved in the browser still wins — that is the one the app itself
   * would use, and the harness should bill the same account the app does.
   */
  const client = useMemo(() => {
    if (saved.client) return saved.client;
    const fallback = process.env.NEXT_PUBLIC_EVAL_FAL_KEY;
    return fallback ? createBrowserFalClient(fallback) : null;
  }, [saved.client]);

  const [model, setModel] = useState<ModelOption>("flux2-dev-edit");
  const [label, setLabel] = useState("baseline");
  const [selected, setSelected] = useState<string[]>(
    WEAPON_FIXTURES.map((w) => w.id)
  );
  const [isRunning, setIsRunning] = useState(false);
  const [status, setStatus] = useState("");
  const [analyses, setAnalyses] = useState<WeaponAnalysis[]>([]);
  const [results, setResults] = useState<CaseResult[]>([]);
  const runAt = useRef("");
  /** Survives the remount that `isRunning` does not. */
  const running = useRef(false);

  const toggle = (id: string) =>
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );

  const update = useCallback((key: string, patch: Partial<CaseResult>) => {
    setResults((prev) =>
      prev.map((r) => (r.key === key ? { ...r, ...patch } : r))
    );
  }, []);

  const run = useCallback(async () => {
    if (!client) {
      setStatus("Add your fal key on the main page, or set FAL_KEY in .env.local.");
      return;
    }
    // `isRunning` disables the button, but a hot reload remounts the page
    // mid-run and re-enables it while the previous run is still in flight.
    // Two overlapping runs fight over the same state and triple the spend.
    if (running.current) return;
    running.current = true;

    setIsRunning(true);
    setResults([]);
    setAnalyses([]);
    runAt.current = new Date().toISOString();

    const upload = (blob: Blob) => client.storage.upload(blob);

    try {
      const chosen = WEAPON_FIXTURES.filter((w) => selected.includes(w.id));

      // ── Characters: only the ones this run will actually reference ──
      //
      // `charactersFor` is pure and keyed on the weapon id, so which
      // characters are needed is known before anything is uploaded.
      // Preparing all of them regardless spent an upload and a vision call
      // on each — for a single-weapon run that was mostly work no case ever
      // used, and on a slow queue it was minutes of staring at "Preparing
      // characters…" before the first forge started.
      const needed = new Set(chosen.flatMap((w) => charactersFor(w.id)));
      const characterFixtures = CHARACTER_FIXTURES.filter((c) =>
        needed.has(c.id)
      );

      // Independent of each other, so there is no reason to queue them one
      // at a time behind a router that can take minutes to answer.
      setStatus(`Preparing ${plural(characterFixtures.length, "character")}…`);
      const characters = new Map<string, { url: string; framing: string }>();
      await pool(
        characterFixtures.map((fixture) => async () => {
          const { url } = await prepare(fixture.path, upload);
          const { framing } = await analyzeCharacterFraming(client, url);
          characters.set(fixture.id, { url, framing });
        }),
        CONCURRENCY
      );

      // ── Weapons: analyse, then expand into cases ──
      const collectedAnalyses: WeaponAnalysis[] = [];
      const pending: CaseResult[] = [];
      const weaponUrls = new Map<string, string>();
      const promptFor = new Map<string, ReturnType<typeof resolveTemplates>[number]>();

      // Analysed in parallel but collected by index, so the grid keeps the
      // fixture order regardless of which answers come back first.
      type Analysed = {
        fixture: (typeof WEAPON_FIXTURES)[number];
        url: string;
        analysis: Awaited<ReturnType<typeof describeEquipment>>;
      };
      const analysed = new Array<Analysed>(chosen.length);
      let done = 0;

      setStatus(`Analysing ${plural(chosen.length, "item")}…`);
      await pool(
        chosen.map((fixture, index) => async () => {
          const { url, blob } = await prepare(fixture.path, upload);
          const analysis = await describeEquipment(client, blob, url);
          analysed[index] = { fixture, url, analysis };
          setStatus(`Analysed ${++done}/${chosen.length} items…`);
        }),
        CONCURRENCY
      );

      for (const { fixture, url, analysis } of analysed) {
        weaponUrls.set(fixture.id, url);
        collectedAnalyses.push({
          weaponId: fixture.id,
          ...analysis,
          mismatch: isItemTypeMismatch(fixture.expect.itemType, analysis.itemType),
        });

        const templates = resolveTemplates(
          analysis.itemType,
          analysis.category as ItemCategory,
          analysis.weapon
        );

        for (const characterId of charactersFor(fixture.id)) {
          for (const template of templates) {
            const k = caseKey(fixture.id, characterId, template.id);
            promptFor.set(k, template);
            pending.push({
              key: k,
              weaponId: fixture.id,
              characterId,
              templateId: template.id,
              status: "pending",
            });
          }
        }
      }

      setAnalyses(collectedAnalyses);
      setResults(pending);
      setStatus(`Forging ${pending.length} cases…`);

      const byWeapon = new Map(collectedAnalyses.map((a) => [a.weaponId, a]));

      await pool(
        pending.map((item) => async () => {
          const template = promptFor.get(item.key)!;
          const analysis = byWeapon.get(item.weaponId)!;
          const character = characters.get(item.characterId)!;
          const started = performance.now();

          update(item.key, { status: "running" });
          try {
            const outcome = await forge(
              {
                characterImageUrl: character.url,
                equipmentImageUrl: weaponUrls.get(item.weaponId),
                prompt: template.prompt,
                model,
                equipmentDescription: analysis.description,
                category: analysis.category,
                itemType: analysis.itemType,
                weapon: analysis.weapon,
                axis: analysis.axis,
                gripQuadrant: analysis.gripQuadrant,
                gripTarget: template.gripTarget,
                aspectRatio: "2:3",
                mirrorCharacter: template.useMirror ?? false,
                poseRef: template.poseRef ?? "",
                characterFraming: character.framing,
              },
              {
                client,
                fetchImage: fetchImageBlob,
                // Grading every case is what makes a 70-image run readable:
                // the flagged ones are where to look first.
                checkResult: (url, forItem) =>
                  checkResult(client, url, forItem),
              }
            );
            update(item.key, {
              status: "done",
              issues: outcome.check.issues,
              checked: outcome.check.checked,
              imageUrl: outcome.imageUrl,
              fullPrompt: outcome.fullPrompt,
              poseRef: template.poseRef ?? "",
              mirrored: template.useMirror ?? false,
              elapsedMs: Math.round(performance.now() - started),
            });
          } catch (err) {
            console.error(`[Eval] ${item.key} failed:`, err);
            update(item.key, {
              status: "failed",
              error: describeError(err),
              elapsedMs: Math.round(performance.now() - started),
            });
          }
        }),
        CONCURRENCY
      );

      setStatus("Run complete.");
    } catch (err) {
      // Setup failures (upload, analysis) abort the whole run, so this is the
      // one error the operator has to see. It used to be `err.message`, which
      // for an SDK error with no message set the status to "" and rendered as
      // a completely blank page — a run that looked like it never started.
      console.error("[Eval] Run aborted:", err);
      setStatus(`Run aborted: ${describeError(err)}`);
    } finally {
      running.current = false;
      setIsRunning(false);
    }
  }, [client, model, selected, update]);

  const summary = useMemo(
    () => ({
      total: results.length,
      done: results.filter((r) => r.status === "done").length,
      failed: results.filter((r) => r.status === "failed").length,
      misidentified: analyses.filter((a) => a.mismatch).length,
      flagged: results.filter((r) => (r.issues?.length ?? 0) > 0).length,
      // Distinguishes a clean run from one where the inspector never worked.
      ungraded: results.filter((r) => r.status === "done" && !r.checked).length,
    }),
    [results, analyses]
  );

  const exportRun = useCallback(async () => {
    const report: EvalReport = {
      runAt: runAt.current || new Date().toISOString(),
      model,
      label,
      analyses,
      cases: results,
      summary,
    };
    setStatus("Packaging…");
    const { blob, filename } = await buildEvalExport(report, fetchImageBlob);
    downloadBlob(blob, filename);
    setStatus(`Exported ${filename}`);
  }, [analyses, label, model, results, summary]);

  if (!isDev) {
    return (
      <main className="p-8 font-body text-forge-muted">
        The eval harness only runs in development.
      </main>
    );
  }

  const grouped = WEAPON_FIXTURES.filter((w) =>
    results.some((r) => r.weaponId === w.id)
  );

  return (
    <main className="max-w-6xl mx-auto px-6 py-8 flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-2xl text-forge-accent tracking-wider uppercase">
          Generation eval
        </h1>
        <p className="text-xs font-body text-forge-muted">
          Runs the fixture grid through the real pipeline on your fal key.
          Export a run before and after a change to compare them.
        </p>
      </header>

      <section className="flex flex-wrap items-end gap-4 p-4 rounded-lg border border-forge-border bg-forge-surface">
        <label className="flex flex-col gap-1 text-xs font-body text-forge-muted">
          Run label
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="px-2 py-1 rounded bg-forge-bg border border-forge-border text-forge-text"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-body text-forge-muted">
          Model
          <select
            value={model}
            onChange={(e) => setModel(e.target.value as ModelOption)}
            className="px-2 py-1 rounded bg-forge-bg border border-forge-border text-forge-text"
          >
            {AVAILABLE_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <button
          onClick={run}
          disabled={isRunning || !client}
          className="px-4 py-2 rounded-lg text-xs font-body border border-forge-accent bg-forge-accent/15 text-forge-accent disabled:opacity-40"
        >
          {isRunning ? "Running…" : "Run matrix"}
        </button>
        <button
          onClick={exportRun}
          disabled={isRunning || results.length === 0}
          className="px-4 py-2 rounded-lg text-xs font-body border border-forge-border text-forge-muted disabled:opacity-40"
        >
          Export run
        </button>
        {status && (
          <span className="text-xs font-body text-forge-muted">{status}</span>
        )}
      </section>

      <section className="flex flex-wrap gap-2">
        {WEAPON_FIXTURES.map((w) => (
          <button
            key={w.id}
            onClick={() => toggle(w.id)}
            title={w.note}
            className={`px-3 py-1.5 text-[11px] font-body rounded border transition-colors ${
              selected.includes(w.id)
                ? "border-forge-accent bg-forge-accent/15 text-forge-accent"
                : "border-forge-border text-forge-muted"
            }`}
          >
            {w.id}
          </button>
        ))}
      </section>

      {results.length > 0 && (
        <p className="text-xs font-body text-forge-muted">
          {summary.done}/{summary.total} done · {summary.failed} failed ·{" "}
          {summary.misidentified} misidentified · {summary.flagged} flagged by
          self-check
          {summary.ungraded > 0 && ` · ${summary.ungraded} could not be graded`}
        </p>
      )}

      {analyses.some((a) => a.mismatch) && (
        <section className="p-3 rounded-lg border border-amber-500/40 bg-amber-500/5 text-xs font-body text-amber-200">
          <strong>Analyser disagreed with the fixture:</strong>
          <ul className="mt-1 list-disc pl-5">
            {analyses
              .filter((a) => a.mismatch)
              .map((a) => (
                <li key={a.weaponId}>
                  {a.weaponId} → read as &ldquo;{a.itemType}&rdquo; (
                  {a.category}, grip {a.gripQuadrant})
                </li>
              ))}
          </ul>
        </section>
      )}

      {grouped.map((weapon) => {
        const rows = results.filter((r) => r.weaponId === weapon.id);
        const analysis = analyses.find((a) => a.weaponId === weapon.id);
        return (
          <section key={weapon.id} className="flex flex-col gap-2">
            <h2 className="font-display text-sm text-forge-text tracking-wide uppercase">
              {weapon.id}
              {analysis && (
                <span className="ml-2 text-[11px] font-body normal-case text-forge-muted">
                  read as “{analysis.itemType}” · grip {analysis.gripQuadrant}
                </span>
              )}
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {rows.map((r) => (
                <figure
                  key={r.key}
                  className={`flex flex-col gap-1 p-2 rounded-lg border bg-forge-surface ${
                    r.issues?.length
                      ? "border-amber-500/50"
                      : "border-forge-border"
                  }`}
                  title={r.fullPrompt ?? r.error ?? ""}
                >
                  <div className="aspect-[2/3] rounded bg-forge-bg overflow-hidden flex items-center justify-center">
                    {r.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={r.imageUrl}
                        alt={r.key}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <span className="text-[10px] font-body text-forge-muted px-2 text-center">
                        {r.status === "failed" ? r.error : r.status}
                      </span>
                    )}
                  </div>
                  <figcaption className="text-[10px] font-body text-forge-muted leading-tight">
                    {r.templateId}
                    {r.mirrored ? " · mirrored" : ""}
                    <br />
                    <span className="opacity-60">{r.characterId}</span>
                    {!!r.issues?.length && (
                      <>
                        <br />
                        <span className="text-amber-300">
                          ⚠ {r.issues.map((i) => i.kind).join(", ")}
                        </span>
                      </>
                    )}
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        );
      })}
    </main>
  );
}
