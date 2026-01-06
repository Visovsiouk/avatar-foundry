import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import PromptInput from "@/components/PromptInput";

describe("PromptInput", () => {
  it("shows 4 template buttons for longsword (held-weapon)", async () => {
    const onChange = vi.fn();
    render(
      <PromptInput
        value=""
        onChange={onChange}
        itemType="longsword"
        itemCategory="held-weapon"
      />,
    );

    // Wait for the auto-select useEffect to fire
    await waitFor(() => {
      expect(onChange).toHaveBeenCalled();
    });

    expect(screen.getByRole("button", { name: "Right hand" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Left hand" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Two hands" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "At hip / belt" })).toBeInTheDocument();
  });

  it("shows great weapon templates for greatsword", async () => {
    const onChange = vi.fn();
    render(
      <PromptInput
        value=""
        onChange={onChange}
        itemType="greatsword"
        itemCategory="held-weapon"
      />,
    );

    await waitFor(() => {
      expect(onChange).toHaveBeenCalled();
    });

    expect(screen.getByRole("button", { name: "Right hand" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Left hand" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ceremonial / point down" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "On back" })).toBeInTheDocument();
  });

  it("shows draw templates for longbow", async () => {
    const onChange = vi.fn();
    render(
      <PromptInput
        value=""
        onChange={onChange}
        itemType="longbow"
        itemCategory="held-weapon"
      />,
    );

    await waitFor(() => {
      expect(onChange).toHaveBeenCalled();
    });

    expect(screen.getByRole("button", { name: "Draw left" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Draw right" })).toBeInTheDocument();
  });

  it("shows shield templates for round shield", async () => {
    const onChange = vi.fn();
    render(
      <PromptInput
        value=""
        onChange={onChange}
        itemType="round shield"
        itemCategory="shield"
      />,
    );

    await waitFor(() => {
      expect(onChange).toHaveBeenCalled();
    });

    expect(screen.getByRole("button", { name: "Left arm" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Right arm" })).toBeInTheDocument();
  });

  it("shows 'Wear on head' for plate helmet (worn-head)", async () => {
    const onChange = vi.fn();
    render(
      <PromptInput
        value=""
        onChange={onChange}
        itemType="plate helmet"
        itemCategory="worn-head"
      />,
    );

    await waitFor(() => {
      expect(onChange).toHaveBeenCalled();
    });

    expect(screen.getByRole("button", { name: "Wear on head" })).toBeInTheDocument();
  });

  it("shows 'Wear accessory' for amulet (accessory)", async () => {
    const onChange = vi.fn();
    render(
      <PromptInput
        value=""
        onChange={onChange}
        itemType="amulet"
        itemCategory="accessory"
      />,
    );

    await waitFor(() => {
      expect(onChange).toHaveBeenCalled();
    });

    expect(screen.getByRole("button", { name: "Wear accessory" })).toBeInTheDocument();
  });

  it("auto-selects first template on mount, calling onChange", async () => {
    const onChange = vi.fn();
    render(
      <PromptInput
        value=""
        onChange={onChange}
        itemType="longsword"
        itemCategory="held-weapon"
      />,
    );

    await waitFor(() => {
      expect(onChange).toHaveBeenCalled();
    });

    // The auto-selected prompt should contain the item name and no raw placeholders
    const firstCallArg = onChange.mock.calls[0][0] as string;
    expect(firstCallArg).toContain("longsword");
    expect(firstCallArg).not.toContain("{item}");
    expect(firstCallArg).not.toContain("{grip}");
  });

  it("clicking a template button calls onChange with a resolved prompt", async () => {
    const onChange = vi.fn();
    render(
      <PromptInput
        value=""
        onChange={onChange}
        itemType="longsword"
        itemCategory="held-weapon"
      />,
    );

    // Wait for auto-select
    await waitFor(() => {
      expect(onChange).toHaveBeenCalled();
    });

    onChange.mockClear();

    // Click a different template
    fireEvent.click(screen.getByRole("button", { name: "Left hand" }));

    expect(onChange).toHaveBeenCalledOnce();
    const prompt = onChange.mock.calls[0][0] as string;
    expect(prompt).toContain("longsword");
    expect(prompt).not.toContain("{item}");
    expect(prompt).not.toContain("{grip}");
  });
});
