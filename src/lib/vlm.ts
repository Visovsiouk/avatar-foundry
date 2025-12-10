/**
 * Parse a VLM response that may be wrapped in markdown code fences.
 * Returns the parsed JSON object, or null if parsing fails.
 */
export function parseVLMResponse<T = Record<string, unknown>>(output: string): T | null {
  try {
    const cleaned = output.replace(/```json\s*/g, "").replace(/```\s*/g, "").trim();
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}
