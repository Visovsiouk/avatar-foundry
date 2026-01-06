import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import AspectRatioSelector from "@/components/AspectRatioSelector";

describe("AspectRatioSelector", () => {
  it("renders 6 ratio buttons with labels", () => {
    render(
      <AspectRatioSelector value="1:1" onChange={vi.fn()} />,
    );
    expect(screen.getByText("1:1")).toBeInTheDocument();
    expect(screen.getByText("3:4")).toBeInTheDocument();
    expect(screen.getByText("2:3")).toBeInTheDocument();
    expect(screen.getByText("9:16")).toBeInTheDocument();
    expect(screen.getByText("4:3")).toBeInTheDocument();
    expect(screen.getByText("16:9")).toBeInTheDocument();
  });

  it("clicking a ratio button calls onChange with the ratio value", () => {
    const onChange = vi.fn();
    render(<AspectRatioSelector value="1:1" onChange={onChange} />);

    fireEvent.click(screen.getByText("3:4"));
    expect(onChange).toHaveBeenCalledWith("3:4");
  });

  it("clicking a different ratio calls onChange with that value", () => {
    const onChange = vi.fn();
    render(<AspectRatioSelector value="1:1" onChange={onChange} />);

    fireEvent.click(screen.getByText("16:9"));
    expect(onChange).toHaveBeenCalledWith("16:9");
  });

  it("shows 'Use suggested' link when suggestedRatio differs from value", () => {
    render(
      <AspectRatioSelector
        value="1:1"
        onChange={vi.fn()}
        suggestedRatio="3:4"
      />,
    );
    expect(
      screen.getByText(/Use suggested/),
    ).toBeInTheDocument();
  });

  it("does NOT show 'Use suggested' when suggestedRatio equals value", () => {
    render(
      <AspectRatioSelector
        value="3:4"
        onChange={vi.fn()}
        suggestedRatio="3:4"
      />,
    );
    expect(screen.queryByText(/Use suggested/)).not.toBeInTheDocument();
  });

  it("clicking 'Use suggested' calls onChange with the suggestedRatio", () => {
    const onChange = vi.fn();
    render(
      <AspectRatioSelector
        value="1:1"
        onChange={onChange}
        suggestedRatio="2:3"
      />,
    );

    fireEvent.click(screen.getByText(/Use suggested/));
    expect(onChange).toHaveBeenCalledWith("2:3");
  });
});
