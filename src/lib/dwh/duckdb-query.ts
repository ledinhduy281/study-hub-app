import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { DuckDBInstance } from "@duckdb/node-api";
import { callSupabaseAdminRpc, getAdminInternalSecret } from "@/lib/auth/admin-session";

interface BlobMeta {
  key: string;
  version_sha: string;
  content_type: string;
  byte_size: number;
  chunk_count: number;
  updated_at: string;
}

const TMP_PREFIX = "studyhub_dwh_";

function cleanupStaleDbFiles(keepFile: string) {
  try {
    const tmpDir = os.tmpdir();
    for (const entry of fs.readdirSync(tmpDir)) {
      if (entry.startsWith(TMP_PREFIX) && entry.endsWith(".duckdb")) {
        const full = path.join(tmpDir, entry);
        if (full !== keepFile) {
          fs.rmSync(full, { force: true });
        }
      }
    }
  } catch {
    // Non-fatal cleanup
  }
}

export async function ensureLocalDuckDbFile(): Promise<{ filePath: string; versionSha: string }> {
  const secret = getAdminInternalSecret();
  if (!secret) {
    throw new Error("ADMIN_INTERNAL_SECRET chưa được cấu hình.");
  }

  const meta = await callSupabaseAdminRpc<BlobMeta | null>("admin_dwh_get_meta", {
    p_secret: secret,
    p_key: "duckdb_latest",
  });
  if (!meta || !meta.version_sha || meta.chunk_count <= 0) {
    throw new Error(
      "Chưa tìm thấy file studyhub_dwh.duckdb trong kho riêng tư. Hãy chạy workflow dwh-elt.yml trước."
    );
  }

  const safeSha = meta.version_sha.replace(/[^a-zA-Z0-9_-]/g, "");
  const targetPath = path.join(os.tmpdir(), `${TMP_PREFIX}${safeSha}.duckdb`);
  if (fs.existsSync(targetPath) && fs.statSync(targetPath).size > 0) {
    return { filePath: targetPath, versionSha: safeSha };
  }

  const chunkPromises = Array.from({ length: meta.chunk_count }, (_, idx) =>
    callSupabaseAdminRpc<string | null>("admin_dwh_get_blob_chunk", {
      p_secret: secret,
      p_key: "duckdb_latest",
      p_version_sha: meta.version_sha,
      p_chunk_index: idx,
    })
  );
  const chunks = await Promise.all(chunkPromises);
  const missingIdx = chunks.findIndex((c) => !c);
  if (missingIdx !== -1) {
    throw new Error(`Thiếu chunk ${missingIdx} của duckdb_latest (sha=${safeSha}).`);
  }

  const gzBuffer = Buffer.concat(chunks.map((c) => Buffer.from(c!, "base64")));
  const rawBuffer = zlib.gunzipSync(gzBuffer);

  const tmpWritePath = `${targetPath}.${process.pid}.tmp`;
  fs.writeFileSync(tmpWritePath, rawBuffer);
  fs.renameSync(tmpWritePath, targetPath);
  cleanupStaleDbFiles(targetPath);

  return { filePath: targetPath, versionSha: safeSha };
}

export async function runZeroCostSqlQuery(
  sanitizedSql: string,
  dryRun: boolean,
  maxRows: number
) {
  const started = performance.now();
  const { filePath, versionSha } = await ensureLocalDuckDbFile();
  const safeLimit = Math.max(1, Math.min(500, Math.floor(maxRows || 200)));

  const instance = await DuckDBInstance.create(filePath, {
    access_mode: "READ_ONLY",
    enable_external_access: "false",
  });
  try {
    const conn = await instance.connect();
    try {
      if (dryRun) {
        const reader = await conn.runAndReadAll(`EXPLAIN ${sanitizedSql}`);
        const planRows = reader.getRowObjectsJson() as Array<Record<string, unknown>>;
        const planText = planRows
          .map((r) => String(r.explain_value ?? r.explain_key ?? ""))
          .filter(Boolean)
          .join("\n");
        return {
          dryRun: true,
          provider: "zero_cost",
          versionSha,
          planText,
          bytesProcessed: 0,
          estimatedCostUsd: 0,
          maxBytesBilled: 0,
          durationMs: Math.round(performance.now() - started),
        };
      }

      const wrappedSql = `SELECT * FROM (${sanitizedSql}) AS _q LIMIT ${safeLimit}`;
      const reader = await conn.runAndReadAll(wrappedSql);
      const columns = reader.columnNames();
      const rows = reader.getRowObjectsJson() as Array<Record<string, unknown>>;

      return {
        dryRun: false,
        provider: "zero_cost",
        jobId: `duckdb-${versionSha}`,
        columns,
        rows,
        rowCount: rows.length,
        bytesProcessed: 0,
        bytesBilled: 0,
        estimatedCostUsd: 0,
        cacheHit: true,
        durationMs: Math.round(performance.now() - started),
      };
    } finally {
      conn.disconnectSync();
    }
  } finally {
    instance.closeSync();
  }
}
