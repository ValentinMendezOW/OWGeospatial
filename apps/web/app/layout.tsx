import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OW GeoSpatial",
  description:
    "Oliver Wyman's internal workbench for location data, network diagnostics and geospatial source planning.",
  icons: {
    icon: "/ow-geospatial-mark.svg",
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
