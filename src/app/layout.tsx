import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Big_Shoulders_Stencil_Text } from "next/font/google";
import "./globals.css";
import LayoutClient from "./LayoutClient";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

const bigShoulders = Big_Shoulders_Stencil_Text({
  variable: "--font-heading",
  subsets: ["latin"],
  weight: "400",
  display: "swap",
});

export const metadata: Metadata = {
  title: "SneakTrack",
  description: "Real-time sneaker tracker",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${bigShoulders.variable} antialiased`}
    >
      <body>
        {}
        <LayoutClient>{children}</LayoutClient>
      </body>
    </html>
  );
}
