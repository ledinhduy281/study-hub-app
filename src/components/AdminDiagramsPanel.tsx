"use client";

import { useEffect, useState } from "react";
import { ExternalLink, Maximize2, X } from "lucide-react";

type DiagramKind = "architecture" | "data-modeling";

export function AdminDiagramsPanel() {
  const [fullscreenDiagram, setFullscreenDiagram] = useState<DiagramKind | null>(null);
  const [archHeight, setArchHeight] = useState<number | null>(null);
  const [dmHeight, setDmHeight] = useState<number>(920);

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const payload = event.data as { type?: string; diagram?: string; height?: number } | null;
      if (!payload || payload.type !== "studyhub-diagram-height") return;
      const h = Number(payload.height);
      if (!Number.isFinite(h) || h < 200 || h > 4000) return;
      if (payload.diagram === "architecture") setArchHeight(h);
      if (payload.diagram === "data-modeling") setDmHeight(h);
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    if (!fullscreenDiagram) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setFullscreenDiagram(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fullscreenDiagram]);

  function syncIframeHeight(iframe: HTMLIFrameElement | null, diagram: DiagramKind) {
    try {
      const h = iframe?.contentDocument?.documentElement?.scrollHeight;
      if (h && h > 200 && h < 4000) {
        if (diagram === "architecture") setArchHeight(Math.ceil(h));
        else setDmHeight(Math.ceil(h));
      }
    } catch {
      // Cross-origin guard; postMessage handles dynamic resize.
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Diagram 1: GCP & SRE Reference Architecture */}
      <div className="surface-card p-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold">
              GCP Data Engineering &amp; SRE Reference Architecture Diagram
            </h3>
            <p className="text-[11.5px] text-[var(--muted)]">
              Sơ đồ kiến trúc tương tác (Pause/Play Flow Animation) hiển thị trọn vẹn không cần cuộn.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFullscreenDiagram("architecture")}
              className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>Toàn màn hình</span>
            </button>
            <a
              href="/architecture-diagram.html"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
            >
              <span>Mở tab mới</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
        <div
          className={`w-full rounded-xl overflow-hidden border border-[var(--border)] bg-[#f8f9fa] ${
            archHeight ? "" : "aspect-[1560/1164]"
          }`}
          style={archHeight ? { height: `${archHeight}px` } : undefined}
        >
          <iframe
            src="/architecture-diagram.html?embed=1"
            title="Study Hub Studio GCP & SRE Architecture Diagram"
            scrolling="no"
            onLoad={(e) => syncIframeHeight(e.currentTarget, "architecture")}
            className="w-full h-full border-0 block"
          />
        </div>
      </div>

      {/* Diagram 2: Data Modeling (Kimball Star Schema & Medallion Lineage) */}
      <div className="surface-card p-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold">
              Data Modeling Diagram — Kimball Star Schema &amp; Medallion Lineage
            </h3>
            <p className="text-[11.5px] text-[var(--muted)]">
              29 file Dataform SQLX · 12 Bronze → 12 Silver → 4 Dimensions × 4 Facts (Crow&apos;s Foot 1:N) → 5 BI/SRE Marts + 2 Assertions.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFullscreenDiagram("data-modeling")}
              className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>Toàn màn hình</span>
            </button>
            <a
              href="/data-modeling-diagram.html"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
            >
              <span>Mở tab mới</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
        <div
          className="w-full rounded-xl overflow-hidden border border-[var(--border)] bg-[#f8fafc]"
          style={{ height: `${dmHeight}px` }}
        >
          <iframe
            src="/data-modeling-diagram.html?embed=1"
            title="Study Hub Studio Data Modeling Diagram"
            scrolling="no"
            onLoad={(e) => syncIframeHeight(e.currentTarget, "data-modeling")}
            className="w-full h-full border-0 block"
          />
        </div>
      </div>

      {/* Zero-scroll Fullscreen Diagram Modal */}
      {fullscreenDiagram && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm p-3 sm:p-4 flex flex-col gap-2"
          role="dialog"
          aria-modal="true"
          aria-label={
            fullscreenDiagram === "architecture"
              ? "GCP & SRE Architecture Diagram"
              : "Data Modeling Diagram"
          }
        >
          <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-slate-900/90 text-white border border-white/10">
            <span className="text-xs sm:text-sm font-semibold truncate">
              {fullscreenDiagram === "architecture"
                ? "GCP Data Engineering & SRE Reference Architecture Diagram"
                : "Data Modeling — Kimball Star Schema & Medallion Lineage"}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={
                  fullscreenDiagram === "architecture"
                    ? "/architecture-diagram.html"
                    : "/data-modeling-diagram.html"
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1.5 text-xs font-medium text-white"
              >
                <span>Mở tab mới</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <button
                type="button"
                onClick={() => setFullscreenDiagram(null)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white text-slate-900 hover:bg-slate-200 px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                <span>Đóng (ESC)</span>
              </button>
            </div>
          </div>
          <div className="flex-1 min-h-0 rounded-xl overflow-hidden bg-white shadow-2xl">
            <iframe
              src={
                fullscreenDiagram === "architecture"
                  ? "/architecture-diagram.html"
                  : "/data-modeling-diagram.html"
              }
              title={
                fullscreenDiagram === "architecture"
                  ? "Fullscreen GCP & SRE Architecture Diagram"
                  : "Fullscreen Data Modeling Diagram"
              }
              scrolling="no"
              className="w-full h-full border-0 block"
            />
          </div>
        </div>
      )}
    </div>
  );
}
