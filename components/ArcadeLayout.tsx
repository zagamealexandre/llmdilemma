import type { ReactNode } from "react";

export default function ArcadeLayout({ children }: { children: ReactNode }) {
  return (
    <div className="arcade-shell">
      <div className="arcade-bg" />
      <div className="arcade-scanlines" />
      <div className="arcade-vignette" />
      <div className="arcade-content">{children}</div>
    </div>
  );
}
