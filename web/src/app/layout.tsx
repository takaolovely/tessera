import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Onest } from "next/font/google";
import { Navbar } from "@/components/Navbar";
import { PayeeGuardProvider } from "@/components/PayeeGuardProvider";
import "./globals.css";

const onest = Onest({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-onest",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-jetbrains-mono",
});

export const metadata: Metadata = {
  title: "Tessera — On-Chain Confirmation of Payee on QDay Aevum",
  description:
    "Stop address poisoning at the EVM layer. Two-part ERC-8004 payee verification paired with EIP-3009 gasless settlement on QDay Aevum.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${onest.variable} ${inter.variable} ${jetbrainsMono.variable} dark`}
    >
      <body className="min-h-screen bg-[#0d0d0f] text-[#fafafa] antialiased selection:bg-[#21d2ed]/25 selection:text-white">
        {/* Subtle global grain overlay */}
        <div
          aria-hidden="true"
          className="noise-overlay pointer-events-none fixed inset-0 z-50 opacity-[0.03]"
        />
        <PayeeGuardProvider>
          <Navbar />
          {children}
        </PayeeGuardProvider>
      </body>
    </html>
  );
}