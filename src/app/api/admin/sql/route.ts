import { NextResponse } from "next/server";
import { z } from "zod";
import { fetchGcpBackend, requireStandaloneAdmin } from "@/lib/auth/admin-session";
import { getActiveDwhProvider, getZeroCostSqlSchema } from "@/lib/dwh/zero-cost-adapter";
import { runZeroCostSqlQuery } from "@/lib/dwh/duckdb-query";
import { validateReadOnlySql } from "@/lib/sql-guard";
import { handleApiError } from "@/lib/api-error";

const SqlQuerySchema = z.object({
  sql: z.string().min(1).max(25_000),
  dryRun: z.boolean().optional(),
  maxRows: z.number().int().min(1).max(500).optional(),
});

export async function GET() {
  try {
    await requireStandaloneAdmin();
    const { provider } = await getActiveDwhProvider();
    if (provider === "zero_cost") {
      const schema = await getZeroCostSqlSchema();
      return NextResponse.json(schema, { status: 200 });
    }
    const { status, data } = await fetchGcpBackend<Record<string, unknown>>("/v1/sql/schema");
    return NextResponse.json({ ...data, provider: "gcp" }, { status });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    await requireStandaloneAdmin();
    const body = SqlQuerySchema.parse(await request.json());
    const check = validateReadOnlySql(body.sql);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }

    const { provider } = await getActiveDwhProvider();
    if (provider === "zero_cost") {
      try {
        const result = await runZeroCostSqlQuery(
          check.sanitized,
          Boolean(body.dryRun),
          body.maxRows || 200
        );
        return NextResponse.json(result, { status: 200 });
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : "Lỗi thực thi truy vấn DuckDB." },
          { status: 400 }
        );
      }
    }

    const { status, data } = await fetchGcpBackend<Record<string, unknown>>("/v1/sql/query", {
      method: "POST",
      body: {
        sql: check.sanitized,
        dryRun: Boolean(body.dryRun),
        maxRows: body.maxRows || 200,
      },
    });
    return NextResponse.json({ ...data, provider: "gcp" }, { status });
  } catch (err) {
    return handleApiError(err);
  }
}
