import { describe, it, expect } from "vitest";
import { parseVLMResponse } from "@/lib/vlm";

describe("parseVLMResponse", () => {
  describe("happy paths", () => {
    it("parses plain JSON string", () => {
      expect(parseVLMResponse('{"key":"value"}')).toEqual({ key: "value" });
    });

    it("parses JSON wrapped in ```json fences", () => {
      const input = '```json\n{"framing":"portrait"}\n```';
      expect(parseVLMResponse(input)).toEqual({ framing: "portrait" });
    });

    it("parses JSON wrapped in bare ``` fences", () => {
      const input = '```\n{"itemType":"longsword"}\n```';
      expect(parseVLMResponse(input)).toEqual({ itemType: "longsword" });
    });

    it("handles whitespace and newlines around fences", () => {
      const input = '  ```json\n  {"a": 1}  \n```  ';
      expect(parseVLMResponse(input)).toEqual({ a: 1 });
    });

    it("handles nested objects", () => {
      const input = '{"outer":{"inner":true},"arr":[1,2]}';
      expect(parseVLMResponse(input)).toEqual({ outer: { inner: true }, arr: [1, 2] });
    });

    it("handles arrays as root value", () => {
      expect(parseVLMResponse("[1,2,3]")).toEqual([1, 2, 3]);
    });

    it("respects generic type parameter", () => {
      const result = parseVLMResponse<{ framing: string }>('{"framing":"full-body"}');
      expect(result?.framing).toBe("full-body");
    });
  });

  describe("failure paths", () => {
    it("returns null for empty string", () => {
      expect(parseVLMResponse("")).toBeNull();
    });

    it("returns null for malformed JSON", () => {
      expect(parseVLMResponse("{ bad: json }")).toBeNull();
    });

    it("returns null for missing closing brace", () => {
      expect(parseVLMResponse('{"key": "value"')).toBeNull();
    });

    it("returns null for non-JSON prose text", () => {
      expect(parseVLMResponse("This is a longsword with ornate handle")).toBeNull();
    });

    it("returns null for code fences wrapping non-JSON", () => {
      expect(parseVLMResponse("```json\nnot json\n```")).toBeNull();
    });

    it("does not throw — always returns T | null", () => {
      expect(() => parseVLMResponse("!!!")).not.toThrow();
      expect(parseVLMResponse("!!!")).toBeNull();
    });
  });
});
