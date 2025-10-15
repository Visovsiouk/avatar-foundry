import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Character Forge — AI Equipment Integration",
  description:
    "Upload a character and equipment image, and let AI seamlessly forge them together into a single cohesive artwork.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="font-body antialiased min-h-screen">
        <div className="noise-overlay" />
        {children}
      </body>
    </html>
  );
}
