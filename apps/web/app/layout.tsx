import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GeoSpatial Capabilities",
  description:
    "A workbench for location data, network diagnostics and geospatial source planning.",
  icons: {
    icon: "/geospatial-mark.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
