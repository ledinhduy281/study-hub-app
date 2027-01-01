"use client";

import { useEffect, useState } from "react";
import { ExternalLink, Maximize2, X } from "lucide-react";

type DiagramKind = "architecture" | "data-modeling";
type ArchMode = "gcp" | "zero_cost";
type ModelMode = "gcp" | "zero_cost";

export function AdminDiagramsPanel() {
  const [fullscreenDiagram, setFullscreenDiagram] = useState<DiagramKind | null>(null);
  const [archMode, setArchMode] = useState<ArchMode>("zero_cost");
  const [modelMode, setModelMode] = useState<ModelMode>("zero_cost");
  const [archHeight, setArchHeight] = useState<number | null>(null);
  const [dmHeight, setDmHeight] = useState<number | null>(null);

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const payload = event.data as { type?: string; diagram?: string; height?: number } | null;
      if (!payload || payload.type !== "studyhub-diagram-height") return;
      const h = Number(payload.height);
      if (!Number.isFinite(h) || h < 200 || h > 4000) return;
      if (payload.diagram === "architecture" || payload.diagram === "zero-cost-arch") {
        setArchHeight(h);
      }
      if (payload.diagram === "data-modeling" || payload.diagram === "zero-cost-modeling") {
        setDmHeight(h);
      }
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

  const archSrc = archMode === "zero_cost" ? "/zero-cost-dwh-diagram.html" : "/architecture-diagram.html";
  const modelSrc =
    modelMode === "zero_cost" ? "/zero-cost-modeling-diagram.html" : "/data-modeling-diagram.html";

  return (
    <div className="flex flex-col gap-5">
      {/* Diagram 1: Reference Architecture */}
      <div className="surface-card p-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold">
              {archMode === "zero_cost"
                ? "Zero-Cost Serverless DWH Architecture (Post-26/01 · $0/mo)"
                : "GCP Data Engineering & SRE Reference Architecture Diagram (≤ 26/01)"}
            </h3>
            <p className="text-[11.5px] text-[var(--muted)]">
              {archMode === "zero_cost"
                ? "Supabase → GitHub Actions → DuckDB + dbt-duckdb + Parquet → Vercel /admin ($0 mãi mãi, 24/7)."
                : "Sơ đồ kiến trúc tương tác (Pause/Play Flow Animation) hiển thị trọn vẹn không cần cuộn."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => {
                  setArchMode("zero_cost");
                  setArchHeight(null);
                }}
                className="rounded-full px-2.5 py-1 cursor-pointer"
                style={
                  archMode === "zero_cost"
                    ? { background: "var(--surface)", color: "var(--text)", boxShadow: "var(--shadow-sm)" }
                    : { color: "var(--muted)" }
                }
              >
                Zero-Cost ($0)
              </button>
              <button
                type="button"
                onClick={() => {
                  setArchMode("gcp");
                  setArchHeight(null);
                }}
                className="rounded-full px-2.5 py-1 cursor-pointer"
                style={
                  archMode === "gcp"
                    ? { background: "var(--surface)", color: "var(--text)", boxShadow: "var(--shadow-sm)" }
                    : { color: "var(--muted)" }
                }
              >
                GCP (≤26/01)
              </button>
            </div>
            <button
              type="button"
              onClick={() => setFullscreenDiagram("architecture")}
              className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>Toàn màn hình</span>
            </button>
            <a
              href={archSrc}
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
            archHeight ? "" : archMode === "zero_cost" ? "aspect-[1560/900]" : "aspect-[1560/1164]"
          }`}
          style={archHeight ? { height: `${archHeight}px` } : undefined}
        >
          <iframe
            key={archSrc}
            src={`${archSrc}?embed=1`}
            title="Study Hub Studio Architecture Diagram"
            scrolling="no"
            onLoad={(e) => syncIframeHeight(e.currentTarget, "architecture")}
            className="w-full h-full border-0 block"
          />
        </div>
      </div>

      {/* Diagram 2: Data Modeling */}
      <div className="surface-card p-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold">
              {modelMode === "zero_cost"
                ? "Data Modeling — Medallion + Silver OBT + Gold Business Marts (dbt-duckdb)"
                : "Data Modeling Diagram — Kimball Star Schema & Medallion Lineage (Dataform)"}
            </h3>
            <p className="text-[11.5px] text-[var(--muted)]">
              {modelMode === "zero_cost"
                ? "12 Bronze (Zero PII) → 5 Silver OBT Views → 9 Gold Marts (Cohort, RFM, ABC, Audit) + 4 dbt Tests."
                : "29 file Dataform SQLX · 12 Bronze → 12 Silver → 4 Dimensions × 4 Facts (Crow's Foot 1:N) → 5 BI/SRE Marts + 2 Assertions."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => {
                  setModelMode("zero_cost");
                  setDmHeight(null);
                }}
                className="rounded-full px-2.5 py-1 cursor-pointer"
                style={
                  modelMode === "zero_cost"
                    ? { background: "var(--surface)", color: "var(--text)", boxShadow: "var(--shadow-sm)" }
                    : { color: "var(--muted)" }
                }
              >
                dbt-duckdb
              </button>
              <button
                type="button"
                onClick={() => {
                  setModelMode("gcp");
                  setDmHeight(null);
                }}
                className="rounded-full px-2.5 py-1 cursor-pointer"
                style={
                  modelMode === "gcp"
                    ? { background: "var(--surface)", color: "var(--text)", boxShadow: "var(--shadow-sm)" }
                    : { color: "var(--muted)" }
                }
              >
                Dataform
              </button>
            </div>
            <button
              type="button"
              onClick={() => setFullscreenDiagram("data-modeling")}
              className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>Toàn màn hình</span>
            </button>
            <a
              href={modelSrc}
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
          className={`w-full rounded-xl overflow-hidden border border-[var(--border)] bg-[#f8fafc] ${
            dmHeight ? "" : modelMode === "zero_cost" ? "aspect-[1660/1080]" : "aspect-[1640/1068]"
          }`}
          style={dmHeight ? { height: `${dmHeight}px` } : undefined}
        >
          <iframe
            key={modelSrc}
            src={`${modelSrc}?embed=1`}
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
              ? "Architecture Diagram"
              : "Data Modeling Diagram"
          }
        >
          <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-slate-900/90 text-white border border-white/10">
            <span className="text-xs sm:text-sm font-semibold truncate">
              {fullscreenDiagram === "architecture"
                ? archMode === "zero_cost"
                  ? "Zero-Cost Serverless DWH Architecture"
                  : "GCP Data Engineering & SRE Reference Architecture"
                : modelMode === "zero_cost"
                ? "dbt-duckdb Medallion + Silver OBT + Gold Business Marts"
                : "Kimball Star Schema & Medallion Lineage (Dataform)"}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={fullscreenDiagram === "architecture" ? archSrc : modelSrc}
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
              src={fullscreenDiagram === "architecture" ? archSrc : modelSrc}
              title="Fullscreen Diagram"
              scrolling="no"
              className="w-full h-full border-0 block"
            />
          </div>
        </div>
      )}
    </div>
  );
}
