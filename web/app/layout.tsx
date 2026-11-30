import type { Metadata } from "next";
import { headers } from "next/headers";
import { cookieToInitialState } from "wagmi";
import { Providers } from "@/components/providers";
import { Navbar } from "@/components/navbar";
import { config } from "@/lib/wagmi";
import "./globals.css";

export const metadata: Metadata = {
  title: "Afterglow | Campus Fest Tickets",
  description: "Discover campus festivals and manage your on-chain ticket.",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const initialState = cookieToInitialState(config, (await headers()).get("cookie"));
  return (
    <html lang="en">
      <body>
        <Providers initialState={initialState}>
          <Navbar />
          {children}
        </Providers>
      </body>
    </html>
  );
}
