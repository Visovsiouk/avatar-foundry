import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import EquipmentAnalysis from "@/components/EquipmentAnalysis";

const defaultProps = {
  itemType: "longsword",
  category: "held-weapon",
  gripQuadrant: "bottom-left",
  description: "A gleaming steel longsword",
  isAnalyzing: false,
  onItemTypeChange: vi.fn(),
  onCategoryChange: vi.fn(),
  onGripQuadrantChange: vi.fn(),
  onDescriptionChange: vi.fn(),
};

describe("EquipmentAnalysis", () => {
  it("shows a spinner and hides the controls while analysing", () => {
    render(<EquipmentAnalysis {...defaultProps} isAnalyzing />);

    expect(screen.getByText("Analyzing...")).toBeInTheDocument();
    expect(screen.queryByLabelText("Item type")).not.toBeInTheDocument();
  });

  it("shows the controls once analysis lands", () => {
    render(<EquipmentAnalysis {...defaultProps} />);

    expect(screen.queryByText("Analyzing...")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Item type")).toHaveValue("longsword");
    expect(screen.getByLabelText("Item category")).toHaveValue("held-weapon");
  });

  it("still offers the controls when analysis identified nothing", () => {
    // Hiding these behind a successful identification is what made the "pick
    // the item type" error message a promise with no way to keep it.
    render(<EquipmentAnalysis {...defaultProps} itemType="" />);

    expect(screen.getByLabelText("Item type")).toBeInTheDocument();
    expect(screen.getByLabelText("Item category")).toBeInTheDocument();
    expect(screen.getByText("Pick an item type…")).toBeInTheDocument();
  });

  it("lets the grip quadrant be corrected, since it decides the flip", () => {
    const onGripQuadrantChange = vi.fn();
    render(
      <EquipmentAnalysis
        {...defaultProps}
        gripQuadrant="bottom-left"
        onGripQuadrantChange={onGripQuadrantChange}
      />
    );

    fireEvent.click(screen.getByText(/hilt/));
    expect(onGripQuadrantChange).toHaveBeenCalledWith("bottom-right");
  });

  it("reports a corrected item type", () => {
    const onItemTypeChange = vi.fn();
    render(
      <EquipmentAnalysis
        {...defaultProps}
        onItemTypeChange={onItemTypeChange}
      />
    );

    fireEvent.change(screen.getByLabelText("Item type"), {
      target: { value: "dagger" },
    });
    expect(onItemTypeChange).toHaveBeenCalledWith("dagger");
  });

  it("reports a corrected category", () => {
    const onCategoryChange = vi.fn();
    render(
      <EquipmentAnalysis
        {...defaultProps}
        onCategoryChange={onCategoryChange}
      />
    );

    fireEvent.change(screen.getByLabelText("Item category"), {
      target: { value: "shield" },
    });
    expect(onCategoryChange).toHaveBeenCalledWith("shield");
  });

  it("keeps an item type the list does not cover", () => {
    // The model can name something outside our options; replacing its answer
    // silently would look like the app ignoring it.
    render(<EquipmentAnalysis {...defaultProps} itemType="moon-glaive" />);
    expect(screen.getByLabelText("Item type")).toHaveValue("moon-glaive");
  });

  it("offers all seven categories", () => {
    render(<EquipmentAnalysis {...defaultProps} />);
    const options = screen
      .getByLabelText("Item category")
      .querySelectorAll("option");
    expect(options).toHaveLength(7);
  });

  it("shows the grip direction for held weapons only", () => {
    const { rerender } = render(<EquipmentAnalysis {...defaultProps} />);
    expect(screen.getByText(/hilt/)).toBeInTheDocument();

    rerender(<EquipmentAnalysis {...defaultProps} category="worn-head" />);
    expect(screen.queryByText(/hilt/)).not.toBeInTheDocument();
  });

  it.each([
    ["held-weapon", "✓ Auto-orient enabled"],
    ["shield", "✓ Arm-side orient"],
    ["worn-body", "✓ No orient needed"],
  ])("explains orientation for %s", (category, note) => {
    render(<EquipmentAnalysis {...defaultProps} category={category} />);
    expect(screen.getByText(note)).toBeInTheDocument();
  });

  it("lets the description be edited", () => {
    const onDescriptionChange = vi.fn();
    render(
      <EquipmentAnalysis
        {...defaultProps}
        onDescriptionChange={onDescriptionChange}
      />
    );

    fireEvent.change(screen.getByLabelText("Equipment description"), {
      target: { value: "A rusted blade" },
    });
    expect(onDescriptionChange).toHaveBeenCalledWith("A rusted blade");
  });
});
