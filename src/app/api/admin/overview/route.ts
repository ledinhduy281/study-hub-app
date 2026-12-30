import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/session";
import { getAdminOverview } from "@/lib/data/repository";
import { handleApiError } from "@/lib/api-error";

export async function GET() {
  try {
    await requireAdmin();
    const overview = await getAdminOverview();
    return NextResponse.json({ overview });
  } catch (err) {
    return handleApiError(err);
  }
}
