#!/usr/bin/env node
/**
 * Renders the repo's static image assets on fal: eval fixtures and pose
 * references.
 *
 * These are checked-in binaries, so the thing worth version-controlling is the
 * recipe that produced them. Re-running this after someone tweaks a pose prompt
 * should reproduce that pose, not a fresh roll of the dice.
 *
 * Existing files are skipped — generation costs money and the common case is
 * adding one asset, not rebuilding the set. Pass --force to overwrite, and a
 * name filter to narrow the run:
 *
 *   node scripts/generate-assets.mjs                  # everything missing
 *   node scripts/generate-assets.mjs two-hands        # matching names only
 *   node scripts/generate-assets.mjs --force bow/     # rebuild the bows
 *
 * Needs FAL_KEY in .env.local.
 */
import { createFalClient } from "@fal-ai/client";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { ASSETS } from "./asset-manifest.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const TEXT_TO_IMAGE = "fal-ai/flux-2-pro";
const EDIT = "fal-ai/flux-2-pro/edit";

async function falKey() {
  const env = await readFile(join(ROOT, ".env.local"), "utf8");
  const match = env.match(/^FAL_KEY=(.+)$/m);
  if (!match) throw new Error("FAL_KEY not found in .env.local");
  return match[1].trim();
}

/** A pose asset can be derived from an existing one, which is what keeps the
 * mannequin, lighting and background identical across the set. */
async function referenceUrls(client, refs) {
  return Promise.all(
    refs.map(async (ref) => {
      const path = join(ROOT, "public", ref);
      if (!existsSync(path)) {
        throw new Error(`reference ${ref} does not exist`);
      }
      const bytes = await readFile(path);
      return client.storage.upload(
        new Blob([bytes], { type: "image/png" }),
        { lifecycle: { expiresIn: "1h" } }
      );
    })
  );
}

/**
 * Mirrors a rendered asset horizontally.
 *
 * Needed because the model treats "the mannequin's right hand" and "the right
 * of the frame" as interchangeable — the same confusion the app's mirror mode
 * exists to route around. Asking for a right-handed archer reliably produced
 * a left-handed one. Re-rolling until it lands the right way is slower and
 * less repeatable than flipping a correct-but-mirrored render, and the pose
 * set is symmetric anyway.
 */
async function mirror(bytes) {
  const { execFile } = await import("node:child_process");
  const { promisify } = await import("node:util");
  const run = promisify(execFile);
  const tmp = join(ROOT, "node_modules", ".cache");
  await mkdir(tmp, { recursive: true });
  const input = join(tmp, "flip-in.png");
  const output = join(tmp, "flip-out.png");
  await writeFile(input, bytes);
  await run("ffmpeg", ["-y", "-i", input, "-vf", "hflip", output]);
  return readFile(output);
}

async function render(client, asset) {
  const shared = {
    prompt: asset.prompt,
    output_format: "png",
    image_size: asset.size ?? { width: 768, height: 1024 },
  };

  const input = asset.refs?.length
    ? { ...shared, image_urls: await referenceUrls(client, asset.refs) }
    : shared;

  const { data } = await client.subscribe(
    asset.refs?.length ? EDIT : TEXT_TO_IMAGE,
    { input, logs: false }
  );

  const url = data?.images?.[0]?.url;
  if (!url) throw new Error("no image in response");

  const response = await fetch(url);
  if (!response.ok) throw new Error(`download failed (HTTP ${response.status})`);
  const bytes = Buffer.from(await response.arrayBuffer());

  return asset.mirror ? mirror(bytes) : bytes;
}

async function main() {
  const args = process.argv.slice(2);
  const force = args.includes("--force");
  const filters = args.filter((a) => !a.startsWith("--"));

  const client = createFalClient({ credentials: await falKey() });

  const selected = ASSETS.filter(
    (a) => filters.length === 0 || filters.some((f) => a.path.includes(f))
  );

  if (selected.length === 0) {
    console.log("No assets matched.");
    return;
  }

  let made = 0;
  let skipped = 0;
  for (const asset of selected) {
    const out = join(ROOT, "public", asset.path);
    if (!force && existsSync(out)) {
      skipped += 1;
      continue;
    }

    process.stdout.write(`${asset.path} … `);
    try {
      const bytes = await render(client, asset);
      await mkdir(dirname(out), { recursive: true });
      await writeFile(out, bytes);
      made += 1;
      console.log(`${(bytes.length / 1024).toFixed(0)} KB`);
    } catch (err) {
      // fal's ApiError carries its reason in `body.detail`, not `message` —
      // reading only the message turns "exhausted balance" into "Forbidden".
      const detail = err?.body?.detail ?? err?.detail;
      const extra =
        typeof detail === "string"
          ? detail
          : detail
            ? JSON.stringify(detail)
            : "";
      console.log(
        `FAILED — ${[err.message, err.status, extra].filter(Boolean).join(" · ")}`
      );
    }
  }

  console.log(`\n${made} generated, ${skipped} already present.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
