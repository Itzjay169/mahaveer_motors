import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  weight: ["500", "600", "700", "800"],
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "M/S Mahaveer Motors | Certified Old Car Sale & Purchase, Re-Finance & Car Spa — Bhubaneswar",
  description:
    "Explore 200-point certified pre-owned cars at M/S Mahaveer Motors, New Cuttack Puri Bypass, Pandara, Bhubaneswar. Proprietor Jilu Prusty. Instant Re-Finance & Car Spa.",
  icons: {
    icon: "/images/brand/mm-logo.jpg",
    apple: "/images/brand/mm-logo.jpg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0B2559",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="light"
      className={`${plusJakarta.variable} ${inter.variable}`}
    >
      <body className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900 antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
