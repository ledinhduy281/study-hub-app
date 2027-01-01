"use client";

import { useEffect, useState } from "react";
import { Database, Download, Play, SearchCode, Table2 } from "lucide-react";
import { ADVANCED_SQL_PRESETS, DUCKDB_SQL_PRESETS } from "@/lib/sql-guard";

interface SchemaDataset {
  dataset: string;
  tables: Array<{ name: string; columns: Array<{ name: string; type: string }> }>;
}

interface QueryResult {
  dryRun?: boolean;
  provider?: "gcp" | "zero_cost";
  gcpDisabled?: boolean;
  jobId?: string;
  planText?: string;
  columns?: string[];
  rows?: Array<Record<string, unknown>>;
  rowCount?: number;
  bytesProcessed?: number;
  bytesBilled?: number;
  estimatedCostUsd?: number;
  maxBytesBilled?: number;
  cacheHit?: boolean;
  durationMs?: number;
  error?: string;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AdminSqlWorkbench() {
  const [provider, setProvider] = useState<"gcp" | "zero_cost">("gcp");
  const [datasets, setDatasets] = useState<SchemaDataset[]>([]);
  const [project, setProject] = useState("erudite-skill-273102");
  const [sql, setSql] = useState(ADVANCED_SQL_PRESETS[0].sql);
  const [running, setRunning] = useState(false);
  const [schemaErr, setSchemaErr] = useState<string | null>(null);
  const [result, setResult] = useState<QueryResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isZeroCost = provider === "zero_cost";
  const presets = isZeroCost ? DUCKDB_SQL_PRESETS : ADVANCED_SQL_PRESETS;

  useEffect(() => {
    fetch("/api/admin/sql", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.provider === "zero_cost") {
          setProvider("zero_cost");
          setSql(DUCKDB_SQL_PRESETS[0].sql);
          if (d.snapshotMissing) {
            setSchemaErr("Chưa có snapshot DuckDB. Hãy chạy GitHub Actions dwh-elt.yml.");
            return;
          }
        } else {
          setProvider("gcp");
          if (d.gcpDisabled) {
            setSchemaErr("GCP Kill Switch đang tắt — không thể tải schema BigQuery.");
            return;
          }
        }
        if (d.datasets) setDatasets(d.datasets);
        if (d.project) setProject(d.project);
      })
      .catch(() => setSchemaErr("Không thể tải schema từ Data Warehouse."));
  }, []);

  async function execute(dryRun: boolean) {
    setRunning(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/admin/sql", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sql, dryRun, maxRows: 200 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || data.detail || "Lỗi thực thi truy vấn.");
      if (data.gcpDisabled) {
        setError("GCP Kill Switch đang tắt — hãy chuyển sang Zero-Cost DuckDB hoặc bật lại GCP.");
        return;
      }
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi thực thi SQL.");
    } finally {
      setRunning(false);
    }
  }

  function exportCsv() {
    if (!result?.columns || !result?.rows) return;
    const header = result.columns.join(",");
    const body = result.rows.map((row) =>
      result.columns!
        .map((col) => {
          const val = row[col];
          const str = val === null || val === undefined ? "" : String(val);
          return `"${str.replace(/"/g, '""')}"`;
        })
        .join(",")
    );
    const blob = new Blob([[header, ...body].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = isZeroCost ? "studyhub-duckdb-result.csv" : "studyhub-bq-result.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const hasOutput = Boolean(result || error);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-4 lg:min-h-[calc(100vh-210px)] items-stretch">
      {/* Schema Explorer */}
      <aside className="surface-card p-4 flex flex-col gap-3 max-h-[520px] lg:max-h-[calc(100vh-210px)] lg:sticky lg:top-20 overflow-y-auto">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
          <Database className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span>Schema Explorer</span>
        </div>
        {schemaErr && <div className="text-[11px] text-[var(--muted)]">{schemaErr}</div>}
        {datasets.map((ds) => (
          <div key={ds.dataset} className="flex flex-col gap-1">
            <div className="text-xs font-bold text-[var(--text)] font-mono">{ds.dataset}</div>
            {ds.tables.map((tbl) => (
              <details key={tbl.name} className="group pl-2">
                <summary className="flex items-center gap-1.5 text-[11.5px] font-mono text-[var(--muted)] hover:text-[var(--accent)] cursor-pointer py-0.5">
                  <Table2 className="h-3 w-3 shrink-0" />
                  <span className="truncate">{tbl.name}</span>
                </summary>
                <div className="pl-4 py-1 flex flex-col gap-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      setSql(
                        isZeroCost
                          ? `SELECT *\nFROM ${ds.dataset}.${tbl.name}\nLIMIT 50`
                          : `SELECT *\nFROM \`${project}.${ds.dataset}.${tbl.name}\`\nLIMIT 50`
                      )
                    }
                    className="text-left text-[10.5px] font-semibold text-[var(--accent)] hover:underline cursor-pointer mb-0.5"
                  >
                    + Chèn SELECT *
                  </button>
                  {tbl.columns.map((c) => (
                    <div key={c.name} className="flex justify-between gap-2 text-[10.5px] font-mono text-[var(--muted)]">
                      <span className="truncate">{c.name}</span>
                      <span className="opacity-70 shrink-0">{c.type}</span>
                    </div>
                  ))}
                </div>
              </details>
            ))}
          </div>
        ))}
      </aside>

      {/* Editor & Results */}
      <div className="flex flex-col gap-4 min-w-0 h-full">
        <div className={`surface-card p-4 flex flex-col gap-3 ${hasOutput ? "" : "flex-1"}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold">
                {isZeroCost
                  ? "DuckDB SQL Workbench (Read-Only · $0/query)"
                  : "BigQuery SQL Workbench (Read-Only)"}
              </h2>
              <p className="text-[11px] text-[var(--muted)]">
                {isZeroCost
                  ? "Hỗ trợ CTE (WITH), Window Functions, QUALIFY · enable_external_access=false · Chặn DDL/DML & đọc file ngoài"
                  : "Hỗ trợ CTE (WITH), Window Functions, QUALIFY, UNNEST · Chặn DDL/DML · Giới hạn 500 MB/query"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={running}
                onClick={() => execute(true)}
                className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                <SearchCode className="h-3.5 w-3.5" />
                <span>{isZeroCost ? "EXPLAIN" : "Dry-run"}</span>
              </button>
              <button
                type="button"
                disabled={running}
                onClick={() => execute(false)}
                className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-semibold cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" />
                <span>{running ? "Đang chạy..." : "Run SQL"}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {presets.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSql(p.sql)}
                title={p.description}
                className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>

          <textarea
            value={sql}
            onChange={(e) => setSql(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                execute(false);
              }
            }}
            rows={hasOutput ? 12 : 20}
            spellCheck={false}
            className={`input-field w-full flex-1 resize-y font-mono text-xs leading-relaxed ${
              hasOutput ? "min-h-[280px]" : "min-h-[460px]"
            }`}
          />

          <div className="text-[11px] text-[var(--muted)]">
            Mẹo: nhấn <kbd className="rounded border border-[var(--border)] px-1 py-0.5 font-mono">⌘/Ctrl + Enter</kbd> để chạy nhanh.
          </div>
        </div>

        {error && (
          <div
            className="rounded-xl px-4 py-3 text-xs font-mono"
            style={{ background: "var(--danger-soft)", color: "var(--danger)" }}
          >
            {error}
          </div>
        )}

        {result?.dryRun && (
          <div className="surface-card p-4 text-xs flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-4">
              <span className="font-bold text-[var(--accent)]">
                {isZeroCost ? "EXPLAIN hợp lệ (DuckDB)" : "Dry-run hợp lệ"}
              </span>
              <span className="tabular">Ước tính quét: <strong>{formatBytes(result.bytesProcessed || 0)}</strong></span>
              <span className="tabular">Chi phí ước tính: <strong>${(result.estimatedCostUsd || 0).toFixed(6)}</strong></span>
              <span className="tabular text-[var(--muted)]">({result.durationMs} ms)</span>
            </div>
            {result.planText && (
              <pre className="rounded-xl bg-[var(--bg)] border border-[var(--border)] p-3 text-[11px] font-mono overflow-x-auto whitespace-pre-wrap">
                {result.planText}
              </pre>
            )}
          </div>
        )}

        {result && !result.dryRun && result.columns && (
          <div className="surface-card p-4 flex flex-col gap-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-3 text-[var(--muted)] tabular">
                <span className="font-bold text-[var(--text)]">{result.rowCount ?? 0} rows</span>
                <span>{isZeroCost ? "$0.00 (local DuckDB)" : `${formatBytes(result.bytesProcessed || 0)} scanned`}</span>
                <span>{result.durationMs} ms</span>
                {result.cacheHit && (
                  <span className="rounded-full px-2 py-0.5 font-bold" style={{ background: "var(--done-bg)", color: "var(--done-text)" }}>
                    {isZeroCost ? "/tmp Cached" : "Cache Hit"}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={exportCsv}
                className="btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </button>
            </div>

            <div className="overflow-x-auto max-h-[420px]">
              <table className="w-full text-left text-xs font-mono border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[var(--muted)]">
                    {result.columns.map((col) => (
                      <th key={col} className="py-2 pr-4 whitespace-nowrap font-bold">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(result.rows || []).map((row, idx) => (
                    <tr key={idx} className="border-b border-[var(--border)] last:border-none">
                      {result.columns!.map((col) => (
                        <td key={col} className="py-1.5 pr-4 whitespace-nowrap max-w-[300px] truncate">
                          {row[col] === null || row[col] === undefined ? (
                            <span className="opacity-40">NULL</span>
                          ) : typeof row[col] === "object" ? (
                            JSON.stringify(row[col])
                          ) : (
                            String(row[col])
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
