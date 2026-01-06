import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import ResultModal from "@/components/ResultModal";
import { GenerationResult } from "@/lib/types";

function makeResult(overrides: Partial<GenerationResult> = {}): GenerationResult {
  return {
    id: "r1",
    characterImageUrl: "https://img/char.png",
    resultImageUrl: "https://img/result.png",
    prompt: "Hold the sword in right hand",
    model: "flux2-pro-edit",
    createdAt: new Date("2025-01-01"),
    ...overrides,
  };
}

describe("ResultModal", () => {
  it("renders nothing when result is null", () => {
    const { container } = render(
      <ResultModal result={null} onClose={vi.fn()} onReuse={vi.fn()} />,
    );
    expect(container.innerHTML).toBe("");
  });

  it("shows the result image", () => {
    render(
      <ResultModal
        result={makeResult()}
        onClose={vi.fn()}
        onReuse={vi.fn()}
      />,
    );
    const img = screen.getByAltText("Generated result");
    expect(img).toHaveAttribute("src", "https://img/result.png");
  });

  it("shows the character image", () => {
    render(
      <ResultModal
        result={makeResult()}
        onClose={vi.fn()}
        onReuse={vi.fn()}
      />,
    );
    expect(screen.getByAltText("Character")).toHaveAttribute(
      "src",
      "https://img/char.png",
    );
  });

  it("shows prompt text", () => {
    render(
      <ResultModal
        result={makeResult({ prompt: "Wield the axe" })}
        onClose={vi.fn()}
        onReuse={vi.fn()}
      />,
    );
    expect(screen.getByText("Wield the axe")).toBeInTheDocument();
  });

  it("shows model text", () => {
    render(
      <ResultModal
        result={makeResult({ model: "flux2-dev-edit" })}
        onClose={vi.fn()}
        onReuse={vi.fn()}
      />,
    );
    expect(screen.getByText("flux2-dev-edit")).toBeInTheDocument();
  });

  it("shows equipment image when equipmentImageUrl is provided", () => {
    render(
      <ResultModal
        result={makeResult({ equipmentImageUrl: "https://img/equip.png" })}
        onClose={vi.fn()}
        onReuse={vi.fn()}
      />,
    );
    const equipImg = screen.getByAltText("Equipment");
    expect(equipImg).toHaveAttribute("src", "https://img/equip.png");
  });

  it("does not show equipment image when equipmentImageUrl is absent", () => {
    render(
      <ResultModal
        result={makeResult()}
        onClose={vi.fn()}
        onReuse={vi.fn()}
      />,
    );
    expect(screen.queryByAltText("Equipment")).not.toBeInTheDocument();
  });

  it("download link has correct href and download attribute", () => {
    render(
      <ResultModal
        result={makeResult({ resultImageUrl: "https://img/dl.png" })}
        onClose={vi.fn()}
        onReuse={vi.fn()}
      />,
    );
    const link = screen.getByRole("link", { name: /download/i });
    expect(link).toHaveAttribute("href", "https://img/dl.png");
    expect(link).toHaveAttribute("download");
  });

  it("clicking close button calls onClose", () => {
    const onClose = vi.fn();
    render(
      <ResultModal result={makeResult()} onClose={onClose} onReuse={vi.fn()} />,
    );
    fireEvent.click(screen.getByText("✕"));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("clicking backdrop calls onClose", () => {
    const onClose = vi.fn();
    const { container } = render(
      <ResultModal result={makeResult()} onClose={onClose} onReuse={vi.fn()} />,
    );
    // The outermost div is the backdrop
    const backdrop = container.firstChild as HTMLElement;
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalled();
  });

  it("clicking inner content does NOT call onClose", () => {
    const onClose = vi.fn();
    render(
      <ResultModal result={makeResult()} onClose={onClose} onReuse={vi.fn()} />,
    );
    // Click on the prompt text inside the modal content
    fireEvent.click(screen.getByText("Hold the sword in right hand"));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("pressing Escape calls onClose", () => {
    const onClose = vi.fn();
    render(
      <ResultModal result={makeResult()} onClose={onClose} onReuse={vi.fn()} />,
    );
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("'Use as new character' button calls onReuse and onClose", () => {
    const onClose = vi.fn();
    const onReuse = vi.fn();
    const result = makeResult();
    render(
      <ResultModal result={result} onClose={onClose} onReuse={onReuse} />,
    );
    fireEvent.click(screen.getByText(/Use as new character/));
    expect(onReuse).toHaveBeenCalledWith(result);
    expect(onClose).toHaveBeenCalledOnce();
  });
});
