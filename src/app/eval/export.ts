import { zip } from "fflate";
import type { CaseResult, WeaponAnalysis } from "@/lib/eval-matrix";

/**
 * Packages an eval run so two runs can be compared offline.
 *
 * The images alone would not be enough: half the point of a run is seeing
 * *why* a case came out the way it did, which means the resolved prompt, the
 * pose reference and the mirror flag have to travel with the picture. The
 * report is keyed by `CaseResult.key`, which is stable across runs, so diffing
 * a before and an after is a join rather than a guess.
 */

export interface EvalReport {
  runAt: string;
  model: string;
  label: string;
  analyses: WeaponAnalysis[];
  cases: CaseResult[];
  summary: {
    total: number;
    done: number;
    failed: number;
    misidentified: number;
  };
}

function stamp(date: Date): string {
  return date.toISOString().replace(/\.\d+Z$/, "").replace(/:/g, "-");
}

function zipAsync(files: Record<string, Uint8Array>): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    // PNGs are already compressed; deflating again costs time and saves little.
    zip(files, { level: 0 }, (err, data) => (err ? reject(err) : resolve(data)));
  });
}

export async function buildEvalExport(
  report: EvalReport,
  fetchImage: (url: string) => Promise<Blob>
): Promise<{ blob: Blob; filename: string }> {
  const files: Record<string, Uint8Array> = {};

  for (const result of report.cases) {
    if (!result.imageUrl) continue;
    try {
      const blob = await fetchImage(result.imageUrl);
      files[`images/${result.key}.png`] = new Uint8Array(
        await blob.arrayBuffer()
      );
    } catch {
      // A missing image is not worth losing the rest of the archive over —
      // the case still appears in the report with its prompt and settings.
    }
  }

  files["report.json"] = new TextEncoder().encode(
    JSON.stringify(report, null, 2)
  );

  const zipped = await zipAsync(files);
  const slug = report.label.trim().replace(/[^a-z0-9]+/gi, "-") || "run";

  return {
    // `.slice()` detaches from fflate's pooled buffer, which Blob would
    // otherwise capture in full.
    blob: new Blob([zipped.slice()], { type: "application/zip" }),
    filename: `eval-${slug}-${stamp(new Date(report.runAt))}.zip`,
  };
}
