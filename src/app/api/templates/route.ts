import { NextResponse } from "next/server";
import { listTemplates } from "@/lib/data/repository";
import { handleApiError } from "@/lib/api-error";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const category = url.searchParams.get("category") || "all";
    const search = url.searchParams.get("q") || "";
    const templates = await listTemplates({ includeAllStatuses: false, category, search });
    return NextResponse.json({ templates });
  } catch (err) {
    return handleApiError(err);
  }
}
