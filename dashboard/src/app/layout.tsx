import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Epistemic Sec — The First DAST for AI Agents",
  description:
    "Dynamic Application Security Testing for AI agents. We don't just build secure agents — we PROVE they're secure. 7D scoring, deterministic exploits, Auth0 Token Vault integration.",
  openGraph: {
    title: "Epistemic Sec — The First DAST for AI Agents",
    description:
      "DAST engine attacks your AI agents to find real vulnerabilities. Before/after Token Vault comparison proves blast radius containment. Built for the Auth0 Authorized to Act Hackathon.",
    type: "website",
    url: "https://dashboard-nine-rho-imflqgwqjy.vercel.app",
    siteName: "Epistemic Sec",
  },
  twitter: {
    card: "summary_large_image",
    title: "Epistemic Sec — The First DAST for AI Agents",
    description:
      "Dynamic security testing for AI agents. 7D scoring, deterministic exploits, Auth0 Token Vault. We PROVE agents are secure.",
  },
  keywords: [
    "AI agents",
    "DAST",
    "security testing",
    "Auth0",
    "Token Vault",
    "AI security",
    "7D scoring",
    "exploit detection",
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white">
        {children}
      </body>
    </html>
  );
}
