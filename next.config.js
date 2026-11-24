/** @type {import('next').NextConfig} */

const isDev = process.env.NODE_ENV !== "production";

/**
 * Hosts the browser legitimately talks to.
 *
 * - `rest.fal.ai` — upload initiation (matched by `*.fal.ai`)
 * - `*.fal.run` — the queue and run APIs
 * - `*.fal.media` — where uploads are PUT, and where results are served from
 *   (`v3b.fal.media` and friends)
 *
 * Our own server is covered by `'self'`. Anthropic is absent on purpose: the
 * browser never calls it, our server does.
 */
const FAL_ORIGINS = [
  "https://*.fal.ai",
  "https://fal.run",
  "https://*.fal.run",
  "https://*.fal.media",
  "https://fal.media",
];

/**
 * Content Security Policy.
 *
 * Load-bearing under BYOK, but not in the way it first appears. `script-src`
 * still needs `'unsafe-inline'`: Next streams the RSC payload through inline
 * `<script>` tags, and the alternative — a per-request nonce via middleware —
 * forces every page to render dynamically, which costs the static landing page
 * that the whole funnel depends on.
 *
 * So the directive actually protecting the user's fal key is **`connect-src`**.
 * A script that manages to run can read `sessionStorage`, but it cannot send
 * what it finds anywhere except fal and us. Exfiltration is the step that turns
 * a key leak into a key theft, and that step is blocked regardless of how the
 * script got there.
 *
 * `'unsafe-eval'` is development-only — React Refresh needs it; production
 * does not.
 */
function contentSecurityPolicy() {
  const scriptSrc = ["'self'", "'unsafe-inline'"];
  if (isDev) scriptSrc.push("'unsafe-eval'");

  // The dev server's hot-reload socket.
  const connectSrc = ["'self'", ...FAL_ORIGINS];
  if (isDev) connectSrc.push("ws://localhost:*", "http://localhost:*");

  return [
    "default-src 'self'",
    `script-src ${scriptSrc.join(" ")}`,
    // Tailwind compiles to a stylesheet, but Next still inlines a few style
    // attributes during hydration.
    "style-src 'self' 'unsafe-inline'",
    // blob: for upload previews, data: for the inline SVG dropdown arrows.
    `img-src 'self' blob: data: ${FAL_ORIGINS.join(" ")}`,
    "font-src 'self' data:",
    `connect-src ${connectSrc.join(" ")}`,
    // No plugins, no embedding, no <base> rewriting, no form posts off-site.
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "frame-src 'none'",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

// No `images.remotePatterns` here on purpose. It configured `next/image`,
// which nothing imports — every image in the app is a plain `<img>`, and under
// BYOK that stays true: the optimizer would proxy the user's artwork through
// our server, which is the one thing this architecture exists to avoid.
const nextConfig = {
  /**
   * Hands `FAL_KEY` to the `/eval` harness in development only.
   *
   * The harness fires dozens of generations per run, so re-pasting a key by
   * hand each time is friction that gets the harness skipped — and a harness
   * nobody runs is worth nothing. This does inline the key into the dev client
   * bundle, which is why it is gated three ways: `isDev` here, a `NODE_ENV`
   * check in the route, and the variable being absent from `.env.example` for
   * production deploys. The normal app path never reads it — users still paste
   * their own key, which is the whole BYOK premise.
   */
  env:
    isDev && process.env.FAL_KEY
      ? { NEXT_PUBLIC_EVAL_FAL_KEY: process.env.FAL_KEY }
      : {},

  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: contentSecurityPolicy(),
          },
          // Belt and braces for frame-ancestors on older browsers.
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=()",
          },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
