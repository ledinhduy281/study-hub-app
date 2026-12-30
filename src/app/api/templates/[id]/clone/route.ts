import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { clonePublicHubToUser, cloneTemplateToUser } from "@/lib/data/repository";
import { handleApiError } from "@/lib/api-error";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const user = await requireUser();
    const url = new URL(request.url);
    const type = url.searchParams.get("type");

    const hub =
      type === "hub"
        ? await clonePublicHubToUser(id, user)
        : await cloneTemplateToUser(id, user);

    if (!hub) {
      return NextResponse.json({ error: "Không tìm thấy template hoặc hub công khai." }, { status: 404 });
    }
    return NextResponse.json({ hub }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
