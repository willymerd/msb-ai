import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MSB AI",
  description: "Second brain chat assistant"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
