import { addDaysISO, estimateFinishDateISO, isWeekendISO } from "@/lib/scheduler";
export { estimateFinishDateISO };

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB (Vercel Serverless limit safety)
export const SUPPORTED_EXTENSIONS = [".pdf", ".docx", ".md", ".txt", ".csv"] as const;

export type StudyPace = "light" | "normal" | "deep";
export type DocumentSourceType = "pdf" | "docx" | "markdown" | "text" | "csv";

export interface ParsedSection {
  title: string;
  lessons: string[];
  estHours: number;
}

export interface ParsedDocumentResult {
  title: string;
  sourceType: DocumentSourceType;
  totalChars: number;
  pageCount?: number;
  sections: ParsedSection[];
  totalHours: number;
  usedFallback: boolean;
}

const MAX_SECTIONS = 30;
const MAX_LESSONS_PER_SECTION = 12;
const MIN_SECTION_HOURS = 0.5;
const MAX_SECTION_HOURS = 12;

const PACE_MULTIPLIER: Record<StudyPace, number> = {
  light: 0.5,
  normal: 1.0,
  deep: 1.75,
};

const MD_HEADING_RE = /^#{1,3}\s+(.+)$/;
const EXPLICIT_CHAPTER_RE =
  /^(chương|phần|bài|mục|chuyên đề|tuần|chủ đề|module|chapter|part|section|unit|week|lesson|topic|lecture|guideline)\s+([0-9IVXivx]+(?:\.[0-9]+)*[a-zA-Z]?)(?:\s*[:.\-–—)]\s*|\s+)(.+)$/i;
const SUB_NUMBERED_RE = /^(\d{1,2}\.\d{1,2}(?:\.\d{1,2})?)[.):\s]+(.+)$/;
const NUMBERED_HEADING_RE = /^(\d{1,2})[.)]\s+(.+)$/;
const BULLET_RE = /^[-*•◦▪‣]\s+(.+)$/;

function cleanLine(raw: string): string {
  let s = raw
    .replace(/[\u0000\u200B-\u200D\uFEFF]/g, "")
    .replace(/\t+/g, "  ")
    .trim();

  // Strip TOC dot leaders + trailing page numbers (e.g., "Chương 1: Tim mạch ........ 12")
  s = s.replace(/\s*(?:\.{2,}|·{2,}|…+|_+)\s*\d{0,4}\s*$/, "").trim();
  // Strip explicit trailing "— p. 12" or "   45"
  s = s.replace(/\s+[–—-]\s*(?:p|tr|trang)\.?\s*\d{1,4}\s*$/i, "").trim();
  s = s.replace(/\s{2,}\d{1,4}\s*$/, "").trim();
  s = s.replace(/\s+/g, " ");
  return s;
}

function truncate(s: string, maxLen: number): string {
  if (s.length <= maxLen) return s;
  return `${s.slice(0, maxLen - 1).trim()}…`;
}

function roundHalfClamped(n: number): number {
  const rounded = Math.round(n * 2) / 2;
  return Math.min(MAX_SECTION_HOURS, Math.max(MIN_SECTION_HOURS, rounded));
}

function estimateSectionHours(lessonCount: number, textChars: number, pace: StudyPace): number {
  const mult = PACE_MULTIPLIER[pace] ?? 1.0;
  const charWeight = Math.min(1.5, Math.floor(textChars / 2000) * 0.25);
  const base = 1.5 + Math.min(lessonCount, 8) * 0.25 + charWeight;
  return roundHalfClamped(base * mult);
}

function inferTitleFromFileName(fileName?: string): string {
  if (!fileName) return "";
  const base = fileName.split(/[\\/]/).pop() || fileName;
  return base
    .replace(/\.(pdf|docx|md|txt|csv)$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}

function getExtension(fileName: string): string {
  const lower = fileName.toLowerCase().trim();
  const idx = lower.lastIndexOf(".");
  return idx >= 0 ? lower.slice(idx) : "";
}

function buildFallbackSections(
  rawText: string,
  pages: string[] | undefined,
  pace: StudyPace
): ParsedSection[] {
  const sections: ParsedSection[] = [];

  const nonEmptyPages = (pages || []).map((p) => p.trim()).filter(Boolean);
  if (nonEmptyPages.length >= 2) {
    const targetChunks = Math.min(MAX_SECTIONS, Math.max(2, Math.min(10, Math.ceil(nonEmptyPages.length / 3))));
    const perChunk = Math.ceil(nonEmptyPages.length / targetChunks);

    for (let i = 0; i < nonEmptyPages.length && sections.length < MAX_SECTIONS; i += perChunk) {
      const slice = nonEmptyPages.slice(i, i + perChunk);
      const startPage = i + 1;
      const endPage = i + slice.length;
      const combined = slice.join("\n");
      const firstMeaningful =
        combined
          .split("\n")
          .map(cleanLine)
          .find((l) => l.length >= 6 && l.length <= 90) || "";
      const rangeLabel = startPage === endPage ? `Trang ${startPage}` : `Trang ${startPage}–${endPage}`;
      const title = firstMeaningful ? `${rangeLabel}: ${truncate(firstMeaningful, 72)}` : rangeLabel;

      const snippets = combined
        .split("\n")
        .map(cleanLine)
        .filter((l) => l.length >= 12 && l.length <= 140)
        .slice(0, 4);

      sections.push({
        title: truncate(title, 120),
        lessons: snippets.length > 0 ? snippets : [`Đọc và tóm tắt nội dung ${rangeLabel}`],
        estHours: estimateSectionHours(snippets.length, combined.length, pace),
      });
    }
    return sections;
  }

  // Paragraph / line chunk fallback
  const lines = rawText
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map(cleanLine)
    .filter((l) => l.length >= 2);

  if (lines.length === 0) {
    return [];
  }

  const targetCount = Math.min(
    MAX_SECTIONS,
    lines.length <= 4 ? lines.length : Math.min(8, Math.max(2, Math.ceil(lines.length / 4)))
  );
  const chunkSize = Math.ceil(lines.length / targetCount);

  for (let i = 0; i < lines.length && sections.length < MAX_SECTIONS; i += chunkSize) {
    const chunk = lines.slice(i, i + chunkSize);
    const partNum = sections.length + 1;
    const head = chunk[0] || `Phần ${partNum}`;
    const lessons = chunk
      .slice(chunk.length > 1 ? 1 : 0, MAX_LESSONS_PER_SECTION + 1)
      .map((l) => truncate(l, 140));
    const charLen = chunk.reduce((s, l) => s + l.length, 0);

    sections.push({
      title: truncate(`Phần ${partNum}: ${head}`, 120),
      lessons: lessons.length > 0 ? lessons : [truncate(head, 140)],
      estHours: estimateSectionHours(lessons.length, charLen, pace),
    });
  }

  return sections;
}

export function parseTextToStudySections(
  rawText: string,
  options?: {
    title?: string;
    pace?: StudyPace;
    sourceType?: DocumentSourceType;
    pageCount?: number;
    pages?: string[];
  }
): ParsedDocumentResult {
  const pace: StudyPace = options?.pace && options.pace in PACE_MULTIPLIER ? options.pace : "normal";
  const sourceType: DocumentSourceType = options?.sourceType || "text";
  const normalized = (rawText || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const totalChars = normalized.trim().length;

  if (totalChars === 0) {
    throw new Error("Tài liệu hoặc nội dung mục lục đang trống.");
  }

  const lines = normalized.split("\n");
  const hasSubHeadings = lines.some((l) => /^#{2,3}\s+/.test(cleanLine(l)));
  const buckets: Array<{ title: string; lessons: string[]; textChars: number }> = [];
  let inferredHeadingTitle = "";
  let skippedDocH1 = false;

  function pushSection(title: string) {
    const cleaned = truncate(title.trim(), 120);
    if (!cleaned) return;
    if (buckets.length >= MAX_SECTIONS) return;
    buckets.push({ title: cleaned, lessons: [], textChars: cleaned.length });
  }

  function addLesson(text: string) {
    const cleaned = truncate(text.trim(), 140);
    if (!cleaned || cleaned.length < 2) return;
    if (buckets.length === 0) return;
    const current = buckets[buckets.length - 1];
    if (current.lessons.length >= MAX_LESSONS_PER_SECTION) return;
    if (current.lessons.some((l) => l.toLowerCase() === cleaned.toLowerCase())) return;
    current.lessons.push(cleaned);
    current.textChars += cleaned.length;
  }

  for (const rawLine of lines) {
    const line = cleanLine(rawLine);
    if (!line || line.length < 2) continue;

    // 1. Markdown heading (# / ## / ###)
    const mdMatch = line.match(MD_HEADING_RE);
    if (mdMatch) {
      const heading = cleanLine(mdMatch[1]);
      if (line.startsWith("# ") && buckets.length === 0 && hasSubHeadings && !skippedDocH1) {
        skippedDocH1 = true;
        if (!options?.title) inferredHeadingTitle = heading;
        continue;
      }
      pushSection(heading);
      continue;
    }

    // 2. Explicit VI/EN chapter marker (Chương 1, Chapter 2, Bài 3, Module 4, ...)
    const chMatch = line.match(EXPLICIT_CHAPTER_RE);
    if (chMatch && line.length <= 130) {
      pushSection(line);
      continue;
    }

    // 3. Sub-numbered heading (1.1, 2.3.1, ...)
    const subMatch = line.match(SUB_NUMBERED_RE);
    if (subMatch && line.length <= 130) {
      if (buckets.length > 0) {
        addLesson(line);
      } else {
        pushSection(line);
      }
      continue;
    }

    // 4. Numbered top-level heading (1. Title, 2) Title)
    const numMatch = line.match(NUMBERED_HEADING_RE);
    if (numMatch && numMatch[2].length >= 3 && line.length <= 105 && !/[;!?]$/.test(numMatch[2])) {
      pushSection(line);
      continue;
    }

    // 5. Bullet item
    const bulletMatch = line.match(BULLET_RE);
    if (bulletMatch) {
      if (buckets.length > 0) {
        addLesson(bulletMatch[1]);
      }
      continue;
    }

    // Accumulate body text length toward current bucket for better hour estimates
    if (buckets.length > 0) {
      buckets[buckets.length - 1].textChars += line.length;
    }
  }

  let usedFallback = false;
  let sections: ParsedSection[];

  if (buckets.length === 0) {
    usedFallback = true;
    sections = buildFallbackSections(normalized, options?.pages, pace);
  } else {
    sections = buckets.slice(0, MAX_SECTIONS).map((b) => ({
      title: b.title,
      lessons:
        b.lessons.length > 0
          ? b.lessons
          : [`Đọc hiểu & ghi chú trọng tâm: ${truncate(b.title, 80)}`],
      estHours: estimateSectionHours(b.lessons.length, b.textChars, pace),
    }));
  }

  // Ensure at least 1 section whenever rawText is non-empty
  if (sections.length === 0) {
    usedFallback = true;
    sections = [
      {
        title: truncate(options?.title || cleanLine(normalized.split("\n")[0] || "Nội dung tự học"), 100),
        lessons: ["Đọc tài liệu và tóm tắt ý chính"],
        estHours: estimateSectionHours(1, totalChars, pace),
      },
    ];
  }

  const totalHours = Math.round(sections.reduce((s, sec) => s + sec.estHours, 0) * 10) / 10;
  const resolvedTitle =
    (options?.title || "").trim() ||
    inferredHeadingTitle ||
    truncate(sections[0]?.title || "Lộ trình tự học", 100);

  return {
    title: resolvedTitle,
    sourceType,
    totalChars,
    pageCount: options?.pageCount,
    sections,
    totalHours,
    usedFallback,
  };
}

export async function parseUploadedDocument(input: {
  buffer: Buffer;
  fileName: string;
  title?: string;
  pace?: StudyPace;
}): Promise<ParsedDocumentResult> {
  if (!input.buffer || input.buffer.byteLength === 0) {
    throw new Error("File tải lên đang trống.");
  }
  if (input.buffer.byteLength > MAX_UPLOAD_BYTES) {
    throw new Error("File vượt quá giới hạn 4 MB. Vui lòng tách nhỏ hoặc dán mục lục trực tiếp.");
  }

  const ext = getExtension(input.fileName);
  const inferredTitle = (input.title || "").trim() || inferTitleFromFileName(input.fileName);

  if (ext === ".pdf") {
    const { extractText } = await import("unpdf");
    const result = await extractText(new Uint8Array(input.buffer), { mergePages: false });
    const pages = Array.isArray(result.text) ? result.text : [String(result.text || "")];
    const joined = pages.join("\n");
    if (joined.trim().length < 5) {
      throw new Error(
        "Không trích xuất được văn bản từ PDF này (có thể là file scan ảnh). Hãy dán mục lục vào ô văn bản."
      );
    }
    return parseTextToStudySections(joined, {
      title: inferredTitle,
      pace: input.pace,
      sourceType: "pdf",
      pageCount: result.totalPages || pages.length,
      pages,
    });
  }

  if (ext === ".docx") {
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ buffer: input.buffer });
    const text = result.value || "";
    if (text.trim().length < 5) {
      throw new Error("File DOCX không có nội dung văn bản đọc được.");
    }
    return parseTextToStudySections(text, {
      title: inferredTitle,
      pace: input.pace,
      sourceType: "docx",
    });
  }

  if (ext === ".md" || ext === ".txt" || ext === ".csv") {
    const text = input.buffer.toString("utf8");
    const sourceType: DocumentSourceType =
      ext === ".md" ? "markdown" : ext === ".csv" ? "csv" : "text";
    return parseTextToStudySections(text, {
      title: inferredTitle,
      pace: input.pace,
      sourceType,
    });
  }

  throw new Error(
    "Định dạng file chưa hỗ trợ. Chỉ nhận .pdf, .docx, .md, .txt hoặc .csv (tối đa 4 MB)."
  );
}
