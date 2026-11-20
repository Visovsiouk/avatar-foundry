/**
 * Landing-page examples and the bundled sample pair.
 *
 * Both are empty until someone adds artwork, and both features hide themselves
 * when empty — a gallery of broken images would be worse than no gallery.
 *
 * ## Why this matters more than it looks
 *
 * There are no free trial forges: nobody generates anything on our account,
 * ever. So these two are the *entire* conversion path. Someone either believes
 * the examples enough to go and get a fal key, or they leave. This file is
 * one array and two paths; the hard part is producing output good enough to
 * convince a stranger in three seconds.
 *
 * ## Adding examples (F1)
 *
 * 1. Run real forges and keep the character, equipment, and result images.
 * 2. Drop them in `public/examples/`.
 * 3. Add an entry to `FORGE_EXAMPLES` below.
 *
 * Pick sets that show the thing that is hard to believe: the equipment design
 * surviving intact, the grip landing in the right hand, the art style holding.
 *
 * ## Adding the sample pair (F2)
 *
 * Drop a character and an equipment image in `public/samples/` and fill in
 * `SAMPLE_PAIR`. They should be images you have the right to ship, and should
 * forge well — this is the first result most people will see.
 */

export interface ForgeExample {
  id: string;
  /** Paths under `public/`. */
  characterImage: string;
  equipmentImage: string;
  resultImage: string;
  /** The placement that produced it, e.g. "Right hand". */
  placement: string;
  /** One short line. What should someone notice about this one? */
  caption: string;
}

export const FORGE_EXAMPLES: ForgeExample[] = [];

export interface SamplePair {
  character: { path: string; filename: string };
  equipment: { path: string; filename: string };
  /** Shown on the button, e.g. "knight + flaming sword". */
  label: string;
}

export const SAMPLE_PAIR: SamplePair | null = null;

export function hasExamples(): boolean {
  return FORGE_EXAMPLES.length > 0;
}

/**
 * Fetches a bundled sample into a `File`, so it can go through exactly the
 * same upload path as something the user picked themselves.
 */
export async function loadSampleFile(
  path: string,
  filename: string
): Promise<File> {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`Sample image is missing (HTTP ${response.status})`);
  }
  const blob = await response.blob();
  return new File([blob], filename, {
    type: blob.type || "image/png",
  });
}

export async function loadSamplePair(
  pair: SamplePair
): Promise<{ character: File; equipment: File }> {
  const [character, equipment] = await Promise.all([
    loadSampleFile(pair.character.path, pair.character.filename),
    loadSampleFile(pair.equipment.path, pair.equipment.filename),
  ]);
  return { character, equipment };
}
