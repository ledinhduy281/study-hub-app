import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { recordAppEvent } from "@/lib/telemetry";

const EventSchema = z.object({
  eventName: z.string().min(1).max(80),
  path: z.string().max(240).optional(),
  hubId: z.string().uuid().optional(),
  templateId: z.string().uuid().optional(),
  category: z.string().max(40).optional(),
  metadata: z.record(z.unknown()).optional(),
});

export async function POST(request: Request) {
  try {
    const body = EventSchema.parse(await request.json());
    const user = await getCurrentUser().catch(() => null);
    await recordAppEvent({
      eventName: body.eventName,
      userId: user?.id || null,
      path: body.path,
      hubId: body.hubId,
      templateId: body.templateId,
      category: body.category,
      metadata: body.metadata,
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
