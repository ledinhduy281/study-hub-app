import { describe, expect, it } from "vitest";
import { generateSchedule, isWeekendISO } from "@/lib/scheduler";
import type { Exam } from "@/types/domain";

const sampleExams: Exam[] = [
  {
    id: "ex-1",
    hubId: "hub-1",
    code: "DP",
    name: "DP-700",
    tag: "DP-700",
    color: "#4b8cf5",
    examDate: "2027-01-08",
    mode: "online",
    estHours: 9,
    result: null,
    links: [],
    position: 0,
  },
  {
    id: "ex-2",
    hubId: "hub-1",
    code: "DE",
    name: "DE Pro",
    tag: "DE PRO",
    color: "#e66b50",
    examDate: "2027-01-12",
    mode: "center",
    estHours: 8,
    result: null,
    links: [],
    position: 1,
  },
];

describe("generateSchedule (AC-04)", () => {
  it("never places study tasks on exam days or rest days", () => {
    const days = generateSchedule({
      hubId: "hub-1",
      startDate: "2027-01-01",
      weekdayHours: 3,
      weekendHours: 5,
      restRanges: [{ start: "2027-01-04", end: "2027-01-05", label: "Nghỉ ngắn" }],
      exams: sampleExams,
    });

    const dRest = days.find((d) => d.date === "2027-01-04");
    const dExam1 = days.find((d) => d.date === "2027-01-08");
    const dExam2 = days.find((d) => d.date === "2027-01-12");

    expect(dRest?.dayType).toBe("rest");
    expect(dRest?.tasks).toHaveLength(0);
    expect(dExam1?.dayType).toBe("exam");
    expect(dExam1?.tasks).toHaveLength(0);
    expect(dExam2?.dayType).toBe("exam");
    expect(dExam2?.tasks).toHaveLength(0);
  });

  it("prioritizes earliest exam deadline and respects daily caps", () => {
    const days = generateSchedule({
      hubId: "hub-1",
      startDate: "2027-01-01",
      weekdayHours: 3,
      weekendHours: 5,
      restRanges: [],
      exams: sampleExams,
    });

    const firstStudyDay = days[0];
    expect(firstStudyDay.tasks[0]?.examId).toBe("ex-1");

    for (const day of days) {
      if (day.dayType !== "study") continue;
      const cap = isWeekendISO(day.date) ? 5 : 3;
      const total = day.tasks.reduce((s, t) => s + t.hours, 0);
      expect(total).toBeLessThanOrEqual(cap + 0.01);
    }

    const totalDp = days
      .flatMap((d) => d.tasks)
      .filter((t) => t.examId === "ex-1")
      .reduce((s, t) => s + t.hours, 0);
    const totalDe = days
      .flatMap((d) => d.tasks)
      .filter((t) => t.examId === "ex-2")
      .reduce((s, t) => s + t.hours, 0);

    expect(totalDp).toBe(9);
    expect(totalDe).toBe(8);
  });
});
