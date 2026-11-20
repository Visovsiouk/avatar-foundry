import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import ImageUploader from "@/components/ImageUploader";

const defaultProps = {
  label: "Character Image",
  sublabel: "Upload your character art",
  icon: "🗡️",
  onImageUploaded: vi.fn(),
  upload: vi.fn(async () => "https://fal.media/uploaded.png"),
  onClear: vi.fn(),
};

function selectFile(name = "hero.png") {
  const input = document.querySelector(
    'input[type="file"]',
  ) as HTMLInputElement;
  expect(input).not.toBeNull();
  const file = new File(["pixel-data"], name, { type: "image/png" });
  fireEvent.change(input, { target: { files: [file] } });
  return file;
}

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

  // ── Direct-to-fal upload path ──
  // The browser uploads on the user's own key; there is no /api/upload to hit.

  it("uploads the selected file and reports the fal URL with a local preview", async () => {
    const onImageUploaded = vi.fn();
    const upload = vi.fn(async () => "https://fal.media/uploaded.png");
    const createObjectURLSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:preview");

    render(
      <ImageUploader
        {...defaultProps}
        upload={upload}
        onImageUploaded={onImageUploaded}
      />,
    );

    const file = selectFile();

    await waitFor(() => expect(upload).toHaveBeenCalledWith(file));
    await waitFor(() =>
      expect(onImageUploaded).toHaveBeenCalledWith(
        "https://fal.media/uploaded.png",
        "blob:preview",
        file,
      ),
    );

    createObjectURLSpy.mockRestore();
  });

  it("hands back the original file, which analysis needs the bytes of", async () => {
    const onImageUploaded = vi.fn();
    render(
      <ImageUploader {...defaultProps} onImageUploaded={onImageUploaded} />,
    );

    const file = selectFile("axe.png");

    await waitFor(() => expect(onImageUploaded).toHaveBeenCalled());
    expect(onImageUploaded.mock.calls[0][2]).toBe(file);
  });

  it("never posts to a server upload route", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    render(<ImageUploader {...defaultProps} />);
    selectFile();

    await waitFor(() => expect(defaultProps.upload).toHaveBeenCalled());
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("reports a failed upload to the parent instead of alerting", async () => {
    const onUploadError = vi.fn();
    const onImageUploaded = vi.fn();
    const upload = vi.fn(async () => {
      throw new Error("fal rejected the upload");
    });
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});

    render(
      <ImageUploader
        {...defaultProps}
        upload={upload}
        onImageUploaded={onImageUploaded}
        onUploadError={onUploadError}
      />,
    );

    selectFile();

    await waitFor(() =>
      expect(onUploadError).toHaveBeenCalledWith("fal rejected the upload"),
    );
    expect(onImageUploaded).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
    alertSpy.mockRestore();
  });

  it("releases the preview URL when the upload fails", async () => {
    const upload = vi.fn(async () => {
      throw new Error("nope");
    });
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:doomed");
    const revokeSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});

    render(
      <ImageUploader
        {...defaultProps}
        upload={upload}
        onUploadError={vi.fn()}
      />,
    );

    selectFile();

    await waitFor(() => expect(revokeSpy).toHaveBeenCalledWith("blob:doomed"));
  });

  // ── Object-URL lifetime ──
  // A blob URL pins its blob until revoked, so every unreleased preview was an
  // image held for the life of the page.

  it("releases the previous preview when a new image replaces it", async () => {
    const onImageUploaded = vi.fn();
    vi.spyOn(URL, "createObjectURL")
      .mockReturnValueOnce("blob:first")
      .mockReturnValueOnce("blob:second");
    const revokeSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});

    render(
      <ImageUploader {...defaultProps} onImageUploaded={onImageUploaded} />,
    );

    selectFile("first.png");
    await waitFor(() => expect(onImageUploaded).toHaveBeenCalledTimes(1));
    expect(revokeSpy).not.toHaveBeenCalled();

    selectFile("second.png");
    await waitFor(() => expect(revokeSpy).toHaveBeenCalledWith("blob:first"));
    expect(revokeSpy).not.toHaveBeenCalledWith("blob:second");
  });

  it("releases the preview when the image is cleared", async () => {
    const onClear = vi.fn();
    const onImageUploaded = vi.fn();
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:cleared");
    const revokeSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});

    const { rerender } = render(
      <ImageUploader
        {...defaultProps}
        onClear={onClear}
        onImageUploaded={onImageUploaded}
      />,
    );

    selectFile();
    await waitFor(() => expect(onImageUploaded).toHaveBeenCalled());

    // The parent shows the preview once it has been handed up.
    rerender(
      <ImageUploader
        {...defaultProps}
        onClear={onClear}
        onImageUploaded={onImageUploaded}
        previewUrl="blob:cleared"
      />,
    );
    fireEvent.click(screen.getByTitle("Remove image"));

    expect(revokeSpy).toHaveBeenCalledWith("blob:cleared");
    expect(onClear).toHaveBeenCalledOnce();
  });

  // ── Bundled sample images ──
  // They take the same path as a hand-picked file so the object-URL lifetime
  // stays owned here rather than duplicated in the page.

  it("uploads a file handed in from outside", async () => {
    const upload = vi.fn(async () => "https://fal.media/sample.png");
    const onImageUploaded = vi.fn();
    const sample = new File(["sample"], "knight.png", { type: "image/png" });

    render(
      <ImageUploader
        {...defaultProps}
        upload={upload}
        onImageUploaded={onImageUploaded}
        pendingFile={sample}
        onPendingConsumed={vi.fn()}
      />,
    );

    await waitFor(() => expect(upload).toHaveBeenCalledWith(sample));
    await waitFor(() =>
      expect(onImageUploaded).toHaveBeenCalledWith(
        "https://fal.media/sample.png",
        expect.any(String),
        sample,
      ),
    );
  });

  it("tells the parent the pending file was taken", async () => {
    const onPendingConsumed = vi.fn();
    render(
      <ImageUploader
        {...defaultProps}
        pendingFile={new File(["s"], "s.png", { type: "image/png" })}
        onPendingConsumed={onPendingConsumed}
      />,
    );

    await waitFor(() => expect(onPendingConsumed).toHaveBeenCalled());
  });

  it("does not re-upload a pending file when the parent re-renders", async () => {
    const upload = vi.fn(async () => "https://fal.media/sample.png");
    const sample = new File(["s"], "s.png", { type: "image/png" });

    const { rerender } = render(
      <ImageUploader
        {...defaultProps}
        upload={upload}
        pendingFile={sample}
        onPendingConsumed={vi.fn()}
      />,
    );

    await waitFor(() => expect(upload).toHaveBeenCalledTimes(1));

    // The parent clears it, then renders again for unrelated reasons.
    rerender(
      <ImageUploader
        {...defaultProps}
        upload={upload}
        pendingFile={null}
        onPendingConsumed={vi.fn()}
      />,
    );
    rerender(
      <ImageUploader
        {...defaultProps}
        upload={upload}
        pendingFile={null}
        onPendingConsumed={vi.fn()}
      />,
    );

    expect(upload).toHaveBeenCalledTimes(1);
  });

  it("ignores an absent pending file", () => {
    const upload = vi.fn(async () => "https://fal.media/x.png");
    render(
      <ImageUploader {...defaultProps} upload={upload} pendingFile={null} />,
    );
    expect(upload).not.toHaveBeenCalled();
  });

  it("releases the preview on unmount", async () => {
    const onImageUploaded = vi.fn();
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:unmounted");
    const revokeSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});

    const { unmount } = render(
      <ImageUploader {...defaultProps} onImageUploaded={onImageUploaded} />,
    );

    selectFile();
    await waitFor(() => expect(onImageUploaded).toHaveBeenCalled());

    unmount();
    expect(revokeSpy).toHaveBeenCalledWith("blob:unmounted");
  });
});
