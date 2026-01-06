import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import ImageUploader from "@/components/ImageUploader";

const defaultProps = {
  label: "Character Image",
  sublabel: "Upload your character art",
  icon: "🗡️",
  onImageUploaded: vi.fn(),
  onClear: vi.fn(),
};

describe("ImageUploader", () => {
  it("shows drop zone with label text when no preview", () => {
    render(<ImageUploader {...defaultProps} />);
    expect(screen.getByText("Character Image")).toBeInTheDocument();
    expect(screen.getByText("Upload your character art")).toBeInTheDocument();
    expect(
      screen.getByText("Drop image here or click to browse"),
    ).toBeInTheDocument();
  });

  it("shows sublabel text", () => {
    render(<ImageUploader {...defaultProps} sublabel="Pick a hero" />);
    expect(screen.getByText("Pick a hero")).toBeInTheDocument();
  });

  it("shows image with alt text when previewUrl is provided", () => {
    render(
      <ImageUploader {...defaultProps} previewUrl="https://img/preview.png" />,
    );
    const img = screen.getByAltText("Character Image");
    expect(img).toHaveAttribute("src", "https://img/preview.png");
  });

  it("does not show drop zone when preview is present", () => {
    render(
      <ImageUploader {...defaultProps} previewUrl="https://img/preview.png" />,
    );
    expect(
      screen.queryByText("Drop image here or click to browse"),
    ).not.toBeInTheDocument();
  });

  it("clear button calls onClear when clicked", () => {
    const onClear = vi.fn();
    render(
      <ImageUploader
        {...defaultProps}
        previewUrl="https://img/preview.png"
        onClear={onClear}
      />,
    );
    const clearBtn = screen.getByTitle("Remove image");
    fireEvent.click(clearBtn);
    expect(onClear).toHaveBeenCalledOnce();
  });

  it("adds asterisk when required prop is true", () => {
    render(<ImageUploader {...defaultProps} required />);
    expect(screen.getByText("*")).toBeInTheDocument();
  });

  it("does not show asterisk when required is false", () => {
    render(<ImageUploader {...defaultProps} required={false} />);
    expect(screen.queryByText("*")).not.toBeInTheDocument();
  });

  it("uploads file via /api/upload and calls onImageUploaded on success", async () => {
    const onImageUploaded = vi.fn();
    const mockUrl = "https://fal.storage/uploaded.png";

    // Mock URL.createObjectURL
    const createObjectURLSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:preview");

    // Mock fetch
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ url: mockUrl }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    render(
      <ImageUploader {...defaultProps} onImageUploaded={onImageUploaded} />,
    );

    // Find the hidden file input and simulate file selection
    const input = document.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    expect(input).not.toBeNull();

    const file = new File(["pixel-data"], "hero.png", { type: "image/png" });
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith("/api/upload", {
        method: "POST",
        body: expect.any(FormData),
      });
    });

    await waitFor(() => {
      expect(onImageUploaded).toHaveBeenCalledWith(mockUrl, "blob:preview");
    });

    createObjectURLSpy.mockRestore();
    fetchSpy.mockRestore();
  });
});
