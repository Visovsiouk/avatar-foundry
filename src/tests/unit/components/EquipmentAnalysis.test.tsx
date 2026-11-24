import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import EquipmentAnalysis, { nextGrip } from "@/components/EquipmentAnalysis";
import type { WeaponClass } from "@/lib/weapon-class";

const defaultProps = {
  itemType: "longsword",
  category: "held-weapon",
  gripQuadrant: "bottom-left",
  description: "A gleaming steel longsword",
  weapon: {
    shape: "blade",
    grip: "versatile",
    isLarge: false,
  } satisfies WeaponClass,
  isAnalyzing: false,
  onItemTypeChange: vi.fn(),
  onCategoryChange: vi.fn(),
  onGripQuadrantChange: vi.fn(),
  onWeaponChange: vi.fn(),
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

  /**
   * Grip and size are correctable for the same reason the quadrant is: they
   * change the output silently. Grip decides which placements exist at all,
   * so a wrong answer removes the two-handed option with nothing on screen to
   * explain the absence.
   *
   * They matter more than the others because the model genuinely cannot get
   * size right from the image: an item alone on a blank background has no
   * scale reference, and everything is framed to fill it. A sword-proportioned
   * dagger came back marked large and was offered the ceremonial pose.
   */
  it("cycles the grip through all three values and back", () => {
    expect(nextGrip("one-handed")).toBe("versatile");
    expect(nextGrip("versatile")).toBe("two-handed");
    expect(nextGrip("two-handed")).toBe("one-handed");
  });

  it("reports a corrected grip without disturbing the rest of the class", () => {
    const onWeaponChange = vi.fn();
    render(
      <EquipmentAnalysis {...defaultProps} onWeaponChange={onWeaponChange} />
    );

    fireEvent.click(screen.getByText("1 or 2 hands"));
    expect(onWeaponChange).toHaveBeenCalledWith({
      shape: "blade",
      grip: "two-handed",
      isLarge: false,
    });
  });

  it("reports a corrected size without disturbing the rest of the class", () => {
    const onWeaponChange = vi.fn();
    render(
      <EquipmentAnalysis {...defaultProps} onWeaponChange={onWeaponChange} />
    );

    fireEvent.click(screen.getByText("normal size"));
    expect(onWeaponChange).toHaveBeenCalledWith({
      shape: "blade",
      grip: "versatile",
      isLarge: true,
    });
  });

  it("hides the grip and size controls for worn items", () => {
    // Neither means anything for a helmet, and offering them implies the
    // placement list would change when it would not.
    render(<EquipmentAnalysis {...defaultProps} category="worn-head" />);

    expect(screen.queryByText("1 or 2 hands")).not.toBeInTheDocument();
    expect(screen.queryByText("normal size")).not.toBeInTheDocument();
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
