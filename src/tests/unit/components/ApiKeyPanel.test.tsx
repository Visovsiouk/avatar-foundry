import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import ApiKeyPanel from "@/components/ApiKeyPanel";
import { formatCost, typicalForgeCost } from "@/lib/pricing";

const accept = vi.fn(async () => ({ ok: true }) as const);

function typeKey(value: string) {
  const input = screen.getByLabelText("Your fal.ai key");
  fireEvent.change(input, { target: { value } });
  return input;
}

describe("ApiKeyPanel", () => {
  it("prompts for a key when none is set", () => {
    render(<ApiKeyPanel apiKey="" onSave={vi.fn()} onClear={vi.fn()} validate={accept} />);
    expect(screen.getByLabelText("Your fal.ai key")).toBeInTheDocument();
  });

  it("states that the key never leaves the browser", () => {
    render(<ApiKeyPanel apiKey="" onSave={vi.fn()} onClear={vi.fn()} validate={accept} />);
    expect(
      screen.getByText(/never reaches our server/i)
    ).toBeInTheDocument();
  });

  it("shows the per-picture cost before asking for the key", () => {
    render(<ApiKeyPanel apiKey="" onSave={vi.fn()} onClear={vi.fn()} validate={accept} />);
    // Computed from the pricing module, not typed in — so it cannot drift away
    // from what the forge button quotes.
    expect(
      screen.getByText(formatCost(typicalForgeCost()))
    ).toBeInTheDocument();
  });

  it("says plainly that there is no server in the loop", () => {
    render(<ApiKeyPanel apiKey="" onSave={vi.fn()} onClear={vi.fn()} validate={accept} />);
    expect(screen.getByText(/we run no server for this/i)).toBeInTheDocument();
  });

  it("links out to fal's key page", () => {
    render(<ApiKeyPanel apiKey="" onSave={vi.fn()} onClear={vi.fn()} validate={accept} />);
    expect(screen.getByText("Get a key from fal")).toHaveAttribute(
      "href",
      "https://fal.ai/dashboard/keys"
    );
  });

  it("masks the key as it is typed", () => {
    render(<ApiKeyPanel apiKey="" onSave={vi.fn()} onClear={vi.fn()} validate={accept} />);
    expect(screen.getByLabelText("Your fal.ai key")).toHaveAttribute(
      "type",
      "password"
    );
  });

  it("disables save until something is typed", () => {
    render(<ApiKeyPanel apiKey="" onSave={vi.fn()} onClear={vi.fn()} validate={accept} />);
    expect(screen.getByRole("button", { name: "Save key" })).toBeDisabled();
  });

  it("ignores a whitespace-only key", () => {
    render(<ApiKeyPanel apiKey="" onSave={vi.fn()} onClear={vi.fn()} validate={accept} />);
    typeKey("   ");
    expect(screen.getByRole("button", { name: "Save key" })).toBeDisabled();
  });

  it("saves a key that validates", async () => {
    const onSave = vi.fn();
    const validate = vi.fn(async () => ({ ok: true }) as const);
    render(<ApiKeyPanel apiKey="" onSave={onSave} onClear={vi.fn()} validate={validate} />);

    typeKey("fal-good");
    fireEvent.click(screen.getByRole("button", { name: "Save key" }));

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith("fal-good", "session")
    );
    expect(validate).toHaveBeenCalledWith("fal-good");
  });

  it("trims the key before saving", async () => {
    const onSave = vi.fn();
    render(
      <ApiKeyPanel apiKey="" onSave={onSave} onClear={vi.fn()} validate={accept} />
    );

    typeKey("  fal-good  ");
    fireEvent.click(screen.getByRole("button", { name: "Save key" }));

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith("fal-good", "session")
    );
  });

  // ── "Remember on this device" ──
  // Default safe, friction removable by choice.

  it("defaults to not remembering the key", () => {
    render(
      <ApiKeyPanel apiKey="" onSave={vi.fn()} onClear={vi.fn()} validate={accept} />
    );
    expect(
      screen.getByRole("checkbox", { name: /remember on this device/i })
    ).not.toBeChecked();
  });

  it("saves to the device when the box is ticked", async () => {
    const onSave = vi.fn();
    render(
      <ApiKeyPanel apiKey="" onSave={onSave} onClear={vi.fn()} validate={accept} />
    );

    fireEvent.click(
      screen.getByRole("checkbox", { name: /remember on this device/i })
    );
    typeKey("fal-good");
    fireEvent.click(screen.getByRole("button", { name: "Save key" }));

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith("fal-good", "device")
    );
  });

  it("warns against ticking it on a shared computer", () => {
    render(
      <ApiKeyPanel apiKey="" onSave={vi.fn()} onClear={vi.fn()} validate={accept} />
    );
    expect(screen.getByText(/shared computer/i)).toBeInTheDocument();
  });

  it("says where an active key is kept", () => {
    const { rerender } = render(
      <ApiKeyPanel
        apiKey="fal-good"
        storage="session"
        onSave={vi.fn()}
        onClear={vi.fn()}
      />
    );
    expect(screen.getByText(/stays in this tab/i)).toBeInTheDocument();

    rerender(
      <ApiKeyPanel
        apiKey="fal-good"
        storage="device"
        onSave={vi.fn()}
        onClear={vi.fn()}
      />
    );
    expect(screen.getByText(/remembered on this device/i)).toBeInTheDocument();
  });

  it("surfaces a rejection and does not save", async () => {
    const onSave = vi.fn();
    const validate = vi.fn(async () => ({
      ok: false as const,
      kind: "invalid" as const,
      message: "fal rejected that key. Check you copied all of it.",
    }));
    render(<ApiKeyPanel apiKey="" onSave={onSave} onClear={vi.fn()} validate={validate} />);

    typeKey("fal-bad");
    fireEvent.click(screen.getByRole("button", { name: "Save key" }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "fal rejected that key. Check you copied all of it."
      )
    );
    expect(onSave).not.toHaveBeenCalled();
  });

  it("shows progress while checking", async () => {
    let release: (v: { ok: true }) => void = () => {};
    const validate = vi.fn(
      () => new Promise<{ ok: true }>((resolve) => (release = resolve))
    );
    render(<ApiKeyPanel apiKey="" onSave={vi.fn()} onClear={vi.fn()} validate={validate} />);

    typeKey("fal-good");
    fireEvent.click(screen.getByRole("button", { name: "Save key" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Checking…" })).toBeDisabled()
    );

    await act(async () => {
      release({ ok: true });
    });
    expect(screen.getByRole("button", { name: "Save key" })).toBeInTheDocument();
  });

  it("confirms an active key instead of showing the field", () => {
    render(
      <ApiKeyPanel apiKey="fal-good" onSave={vi.fn()} onClear={vi.fn()} validate={accept} />
    );
    expect(screen.queryByLabelText("Your fal.ai key")).not.toBeInTheDocument();
    expect(screen.getByText(/fal key active/i)).toBeInTheDocument();
  });

  it("never renders the key itself", () => {
    const { container } = render(
      <ApiKeyPanel
        apiKey="fal-secret-value"
        onSave={vi.fn()}
        onClear={vi.fn()}
        validate={accept}
      />
    );
    expect(container.innerHTML).not.toContain("fal-secret-value");
  });

  it("clears an active key on request", () => {
    const onClear = vi.fn();
    render(
      <ApiKeyPanel apiKey="fal-good" onSave={vi.fn()} onClear={onClear} validate={accept} />
    );
    fireEvent.click(screen.getByRole("button", { name: "Clear key" }));
    expect(onClear).toHaveBeenCalledOnce();
  });
});
