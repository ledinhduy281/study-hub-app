import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createHub, listHubSummaries } from "@/lib/data/repository";
import { handleApiError } from "@/lib/api-error";
import { recordAppEvent } from "@/lib/telemetry";
import { recordSreMetric } from "@/lib/sre";

const CreateHubSchema = z.object({
  title: z.string().min(2).max(120),
  description: z.string().max(600).optional(),
  category: z.string().min(1).max(40).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  weekdayHours: z.number().min(0.5).max(12),
  weekendHours: z.number().min(0.5).max(16),
  restRanges: z
    .array(
      z.object({
        start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        label: z.string().min(1).max(120),
      })
    )
    .optional(),
  isPublic: z.boolean().optional(),
  includeDp700Quiz: z.boolean().optional(),
  exams: z
    .array(
      z.object({
        code: z.string().min(1).max(8),
        name: z.string().min(2).max(120),
        tag: z.string().min(1).max(16),
        color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
        examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        examTime: z.string().max(60).optional(),
        locationName: z.string().max(180).optional(),
        mapUrl: z.string().url().optional().or(z.literal("")),
        mode: z.enum(["online", "center"]).optional(),
        estHours: z.number().min(0.5).max(400),
        domains: z
          .array(
            z.object({
              title: z.string().min(1).max(160),
              resourceUrl: z.string().url().optional(),
              resourceLabel: z.string().max(120).optional(),
              labDescription: z.string().max(500).optional(),
              lessons: z.array(z.string().min(1).max(200)).max(20),
            })
          )
          .max(40)
          .optional(),
      })
    )
    .min(1, "Cần ít nhất 1 mục tiêu để tạo lộ trình."),
});

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const url = new URL(request.url);
    const scope = url.searchParams.get("scope");
    if (scope === "all" && user.role === "admin") {
      return NextResponse.json({ hubs: await listHubSummaries() });
    }
    return NextResponse.json({ hubs: await listHubSummaries(user.id) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  const started = performance.now();
  try {
    const user = await requireUser();
    const body = CreateHubSchema.parse(await request.json());
    const hub = await createHub(user, {
      ...body,
      exams: body.exams.map((ex) => ({
        ...ex,
        mapUrl: ex.mapUrl || undefined,
      })),
    });
    await Promise.all([
      recordAppEvent({
        eventName: body.exams.every((e) => e.code === "GOAL") ? "self_study_hub_created" : "exam_hub_created",
        userId: user.id,
        hubId: hub.id,
        category: hub.category,
        path: `/hubs/${hub.slug}`,
        metadata: { examCount: body.exams.length },
      }),
      recordSreMetric({
        route: "/api/hubs",
        method: "POST",
        statusCode: 201,
        latencyMs: performance.now() - started,
      }),
    ]);
    return NextResponse.json({ hub }, { status: 201 });
  } catch (err) {
    const res = handleApiError(err);
    await recordSreMetric({
      route: "/api/hubs",
      method: "POST",
      statusCode: res.status,
      latencyMs: performance.now() - started,
    });
    return res;
  }
}
