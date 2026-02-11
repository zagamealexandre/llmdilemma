import "./globals.css";
import "./styles/arcade.css";
import type { ReactNode } from "react";

export const metadata = {
  title: "LLM Dilemma",
  description: "Multi-provider Prisoner's Dilemma arena"
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
      </body>
    </html>
  );
}
