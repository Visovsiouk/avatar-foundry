/**
 * Turning a thrown value into something worth showing someone.
 *
 * This exists because `err.message` on its own kept producing empty strings.
 * The failures in this app are mostly canvas and network ones, and those
 * arrive as `DOMException`s and SDK error objects that often carry no message
 * at all — which surfaced to users as an error ending in a bare "()", and in
 * one case as a status line that rendered as nothing because the empty string
 * was falsy. A message that says nothing is worse than a clumsy one: there is
 * nothing to search for and no way to tell a quota error from a decode error.
 */

/** Pulls whatever detail a fal SDK error is carrying. */
function nestedDetail(err: object): string {
  const record = err as Record<string, unknown>;

  const status = typeof record.status === "number" ? record.status : undefined;

  const body = record.body as Record<string, unknown> | undefined;
  const detail = body?.detail ?? record.detail;
  if (typeof detail === "string" && detail) {
    return status ? `HTTP ${status}: ${detail}` : detail;
  }
  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0] as Record<string, unknown>;
    const message = typeof first?.msg === "string" ? first.msg : null;
    if (message) return status ? `HTTP ${status}: ${message}` : message;
  }

  if (status) return `HTTP ${status}`;
  return "";
}

export function describeError(err: unknown): string {
  if (err instanceof Error) {
    const detail = nestedDetail(err);
    if (err.message && detail && !err.message.includes(detail)) {
      return `${err.message} — ${detail}`;
    }
    if (err.message) return err.message;
    if (detail) return detail;
    return err.name || "unknown error";
  }

  if (err && typeof err === "object") {
    const detail = nestedDetail(err);
    if (detail) return detail;
  }

  const described = String(err);
  return !described || described === "[object Object]"
    ? "unknown error"
    : described;
}
