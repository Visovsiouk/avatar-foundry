import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import Gallery from "@/components/Gallery";
import { GenerationResult } from "@/lib/types";

function makeResult(overrides: Partial<GenerationResult> = {}): GenerationResult {
  return {
    id: "r1",
    characterImageUrl: "https://img/char.png",
    resultImageUrl: "https://img/result.png",
    prompt: "Hold the sword",
    model: "flux2-pro-edit",
    createdAt: new Date("2025-01-01"),
    ...overrides,
  };
}

describe("Gallery", () => {
  it("shows empty message when results array is empty", () => {
    render(<Gallery results={[]} onSelect={vi.fn()} />);
    expect(
      screen.getByText("Your forged creations will appear here"),
    ).toBeInTheDocument();
  });

  it("renders correct number of image buttons", () => {
    const results = [
      makeResult({ id: "1" }),
      makeResult({ id: "2" }),
      makeResult({ id: "3" }),
    ];
    render(<Gallery results={results} onSelect={vi.fn()} />);
    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(3);
  });

  it("renders images with resultImageUrl as src", () => {
    const results = [makeResult({ id: "1", resultImageUrl: "https://img/r1.png" })];
    render(<Gallery results={results} onSelect={vi.fn()} />);
    const img = screen.getByRole("img");
    expect(img).toHaveAttribute("src", "https://img/r1.png");
  });

  it("calls onSelect with the clicked result", () => {
    const onSelect = vi.fn();
    const results = [
      makeResult({ id: "a", prompt: "first" }),
      makeResult({ id: "b", prompt: "second" }),
    ];
    render(<Gallery results={results} onSelect={onSelect} />);

    const buttons = screen.getAllByRole("button");
    fireEvent.click(buttons[1]);

    expect(onSelect).toHaveBeenCalledOnce();
    expect(onSelect).toHaveBeenCalledWith(results[1]);
  });
});
