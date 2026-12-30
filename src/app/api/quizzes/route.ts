import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createQuizBank, listQuizzes } from "@/lib/data/repository";
import { parseQuizImport } from "@/lib/quiz-engine";
import { handleApiError } from "@/lib/api-error";

const CreateQuizBodySchema = z.object({
  hubId: z.string().nullable().optional(),
  isPublic: z.boolean().optional(),
  rawBank: z.unknown(),
});

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const hubId = url.searchParams.get("hubId") || undefined;
    const quizzes = await listQuizzes(hubId);
    return NextResponse.json({ quizzes });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = CreateQuizBodySchema.parse(await request.json());
    const parsed = parseQuizImport(body.rawBank);
    const bank = await createQuizBank(user, body.hubId || null, parsed, Boolean(body.isPublic));
    return NextResponse.json({ quiz: bank }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
