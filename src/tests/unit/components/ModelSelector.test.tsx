import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import ModelSelector from "@/components/ModelSelector";

describe("ModelSelector", () => {
  it("renders 3 model cards with names", () => {
    render(<ModelSelector value="flux2-pro-edit" onChange={vi.fn()} />);
    expect(screen.getByText("FLUX.2 Pro Edit")).toBeInTheDocument();
    expect(screen.getByText("FLUX.2 Dev Edit")).toBeInTheDocument();
    expect(screen.getByText("FLUX.2 Flex Edit")).toBeInTheDocument();
  });

  it("renders 3 model buttons", () => {
    render(<ModelSelector value="flux2-pro-edit" onChange={vi.fn()} />);
    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(3);
  });

  it("shows 'Best' badge for recommended model", () => {
    render(<ModelSelector value="flux2-dev-edit" onChange={vi.fn()} />);
    expect(screen.getByText("Best")).toBeInTheDocument();
  });

  it("clicking a model calls onChange with its id", () => {
    const onChange = vi.fn();
    render(<ModelSelector value="flux2-pro-edit" onChange={onChange} />);

    fireEvent.click(screen.getByText("FLUX.2 Dev Edit"));
    expect(onChange).toHaveBeenCalledWith("flux2-dev-edit");
  });

  it("clicking a different model calls onChange with correct id", () => {
    const onChange = vi.fn();
    render(<ModelSelector value="flux2-pro-edit" onChange={onChange} />);

    fireEvent.click(screen.getByText("FLUX.2 Flex Edit"));
    expect(onChange).toHaveBeenCalledWith("flux2-flex-edit");
  });
});
