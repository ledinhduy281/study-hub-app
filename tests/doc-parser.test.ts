import { describe, expect, it } from "vitest";
import {
  estimateFinishDateISO,
  MAX_UPLOAD_BYTES,
  parseTextToStudySections,
  parseUploadedDocument,
} from "@/lib/doc-parser";

describe("parseTextToStudySections (AC-20)", () => {
  it("extracts Vietnamese clinical guideline TOC and strips dot leaders", () => {
    const toc = `
Chương 1: Tăng huyết áp & Bệnh mạch vành ........ 5
1.1 Phân tầng nguy cơ tim mạch ........ 7
1.2 Lựa chọn thuốc hạ áp đầu tay ........ 12
Chương 2: Đái tháo đường típ 2 ........ 25
2.1 Phác đồ ADA mới nhất ........ 28
- Theo dõi HbA1c & mục tiêu đường huyết
Chương 3: Kháng sinh kinh nghiệm & Nhiễm khuẩn ........ 40
`;

    const res = parseTextToStudySections(toc, {
      title: "Nội khoa cập nhật",
      pace: "normal",
    });

    expect(res.usedFallback).toBe(false);
    expect(res.sections).toHaveLength(3);
    expect(res.sections[0].title).toBe("Chương 1: Tăng huyết áp & Bệnh mạch vành");
    expect(res.sections[0].lessons).toEqual([
      "1.1 Phân tầng nguy cơ tim mạch",
      "1.2 Lựa chọn thuốc hạ áp đầu tay",
    ]);
    expect(res.sections[1].lessons).toHaveLength(2);
    expect(res.totalHours).toBeGreaterThan(0);
  });

  it("extracts Markdown headings and uses H1 as inferred title", () => {
    const md = `
# Học Kinh tế vi mô cơ bản
## Cung và cầu thị trường
- Đường cung và đường cầu
- Điểm cân bằng giá
## Độ co giãn
- Co giãn theo giá
- Co giãn theo thu nhập
`;

    const res = parseTextToStudySections(md, { sourceType: "markdown", pace: "normal" });
    expect(res.title).toBe("Học Kinh tế vi mô cơ bản");
    expect(res.usedFallback).toBe(false);
    expect(res.sections).toHaveLength(2);
    expect(res.sections[0].lessons).toEqual(["Đường cung và đường cầu", "Điểm cân bằng giá"]);
  });

  it("supports numbered outline headings", () => {
    const outline = `
1. Giới thiệu giải phẫu hệ hô hấp
- Đường dẫn khí trên
2. Sinh lý trao đổi khí tại phế nang
- Áp suất riêng phần O2 và CO2
`;
    const res = parseTextToStudySections(outline, { pace: "normal" });
    expect(res.usedFallback).toBe(false);
    expect(res.sections).toHaveLength(2);
    expect(res.sections[0].title).toContain("Giới thiệu giải phẫu hệ hô hấp");
  });

  it("falls back cleanly to balanced chunks for unstructured text and pages", () => {
    const plain = `Đây là đoạn văn mô tả bài học đầu tiên về sinh lý tim.\nNó giải thích chu chuyển tim và tiếng tim bình thường.\nTiếp theo là phần điện tâm đồ cơ bản cho bác sĩ nội trú.\nCuối cùng là các rối loạn nhịp thường gặp trên lâm sàng.`;
    const resText = parseTextToStudySections(plain, { pace: "normal" });
    expect(resText.usedFallback).toBe(true);
    expect(resText.sections.length).toBeGreaterThanOrEqual(2);

    const pages = ["Trang 1 nội dung A", "Trang 2 nội dung B", "Trang 3 nội dung C", "Trang 4 nội dung D"];
    const resPdf = parseTextToStudySections(pages.join("\n"), {
      sourceType: "pdf",
      pages,
      pageCount: 4,
      pace: "normal",
    });
    expect(resPdf.usedFallback).toBe(true);
    expect(resPdf.sections.length).toBeGreaterThanOrEqual(2);
    expect(resPdf.sections[0].title).toContain("Trang");
  });

  it("scales estHours by pace (light < normal < deep) and clamps to 0.5..12h", () => {
    const sample = `
Chapter 1: Foundations
- Concept A
- Concept B
- Concept C
Chapter 2: Practice
- Case study 1
- Case study 2
`;
    const light = parseTextToStudySections(sample, { pace: "light" });
    const normal = parseTextToStudySections(sample, { pace: "normal" });
    const deep = parseTextToStudySections(sample, { pace: "deep" });

    expect(light.totalHours).toBeLessThan(normal.totalHours);
    expect(normal.totalHours).toBeLessThan(deep.totalHours);

    for (const sec of [...light.sections, ...normal.sections, ...deep.sections]) {
      expect(sec.estHours).toBeGreaterThanOrEqual(0.5);
      expect(sec.estHours).toBeLessThanOrEqual(12);
    }
  });

  it("caps extracted sections to 30 maximum", () => {
    const many = Array.from({ length: 45 }, (_, i) => `Chương ${i + 1}: Chủ đề số ${i + 1}`).join("\n");
    const res = parseTextToStudySections(many, { pace: "normal" });
    expect(res.sections.length).toBe(30);
  });
});

describe("parseUploadedDocument validation (AC-19)", () => {
  it("rejects unsupported file extensions and oversized buffers", async () => {
    await expect(
      parseUploadedDocument({
        buffer: Buffer.from("hello"),
        fileName: "malware.exe",
      })
    ).rejects.toThrow(/Định dạng file chưa hỗ trợ/);

    await expect(
      parseUploadedDocument({
        buffer: Buffer.alloc(MAX_UPLOAD_BYTES + 1, 65),
        fileName: "huge.txt",
      })
    ).rejects.toThrow(/4 MB/);
  });

  it("parses UTF-8 markdown buffers cleanly", async () => {
    const res = await parseUploadedDocument({
      buffer: Buffer.from("# Sách Y khoa\n## Bài 1: Tim mạch\n- Suy tim\n", "utf8"),
      fileName: "noi-khoa.md",
      pace: "normal",
    });
    expect(res.sourceType).toBe("markdown");
    expect(res.sections).toHaveLength(1);
    expect(res.sections[0].title).toBe("Bài 1: Tim mạch");
  });
});

describe("estimateFinishDateISO", () => {
  it("advances past start date based on weekday and weekend hours", () => {
    // 2027-01-04 is Monday, 1.5h weekday
    const finish = estimateFinishDateISO("2027-01-04", 6, 1.5, 3);
    expect(finish).toBe("2027-01-08");
  });
});
