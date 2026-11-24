import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import LatestResultPanel from "@/components/LatestResultPanel";
import type { ResultIssue } from "@/lib/self-check";

const IMAGE = "https://v3.fal.media/files/result.png";

const defaultProps = {
  imageUrl: IMAGE,
  isGenerating: false,
  onDetails: vi.fn(),
  onReuse: vi.fn(),
};

const DUPLICATE: ResultIssue = {
  kind: "duplicate",
  message: "There look to be 2 longbows in the picture instead of one.",
};

describe("LatestResultPanel", () => {
  it("shows the result image once there is one", () => {
    render(<LatestResultPanel {...defaultProps} />);
    expect(screen.getByAltText("Result")).toHaveAttribute("src", IMAGE);
  });

  it("says nothing about quality when nothing was found", () => {
    render(<LatestResultPanel {...defaultProps} issues={[]} />);
    expect(screen.queryByText(/may have come out wrong/i)).not.toBeInTheDocument();
  });

  /**
   * The warning is a second opinion, not a gate.
   *
   * The generation is already paid for by the time it is inspected, and the
   * inspector is a vision model that can be wrong — so a flagged image is
   * still shown at full size and still downloadable. Hiding it, or replacing
   * it with an error, would take something the user bought over a guess.
   */
  it("warns about what it found without hiding the image", () => {
    render(<LatestResultPanel {...defaultProps} issues={[DUPLICATE]} />);

    expect(screen.getByText(/may have come out wrong/i)).toBeInTheDocument();
    expect(screen.getByText(DUPLICATE.message)).toBeInTheDocument();

    // Still shown, still downloadable.
    expect(screen.getByAltText("Result")).toHaveAttribute("src", IMAGE);
    expect(screen.getByText("⬇ Download")).toHaveAttribute("href", IMAGE);
  });

  it("lists every issue it was given", () => {
    const issues: ResultIssue[] = [
      DUPLICATE,
      { kind: "hands", message: "The hands look malformed." },
    ];
    render(<LatestResultPanel {...defaultProps} issues={issues} />);

    for (const issue of issues) {
      expect(screen.getByText(issue.message)).toBeInTheDocument();
    }
  });

  it("points at the way out", () => {
    // A warning with no suggested action is just a worse picture.
    render(<LatestResultPanel {...defaultProps} issues={[DUPLICATE]} />);
    expect(screen.getByText(/re-forge to roll again/i)).toBeInTheDocument();
  });

  it("shows no warning while a forge is still running", () => {
    render(
      <LatestResultPanel
        {...defaultProps}
        imageUrl=""
        isGenerating
        issues={[DUPLICATE]}
      />
    );
    expect(screen.getByText(/Forging/i)).toBeInTheDocument();
    expect(screen.queryByText(DUPLICATE.message)).not.toBeInTheDocument();
  });
});
