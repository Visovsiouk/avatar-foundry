"use client";

interface ErrorBannerProps {
  message: string;
  /**
   * An image that was generated and paid for but could not be corrected.
   * Offered as a labelled escape hatch rather than presented as the result —
   * handing back a mirrored character as though it were right is the failure
   * this whole path exists to avoid.
   */
  recoveredImageUrl?: string;
}

export default function ErrorBanner({
  message,
  recoveredImageUrl,
}: ErrorBannerProps) {
  if (!message) return null;

  return (
    <div
      role="alert"
      className="px-4 py-3 rounded-lg bg-forge-danger/10 border border-forge-danger/30 text-forge-danger text-sm font-body animate-fade-in flex flex-col gap-2"
    >
      <span>{message}</span>
      {recoveredImageUrl && (
        <a
          href={recoveredImageUrl}
          target="_blank"
          rel="noopener noreferrer"
          download
          className="self-start underline hover:no-underline"
        >
          Download it anyway (still mirrored)
        </a>
      )}
    </div>
  );
}
