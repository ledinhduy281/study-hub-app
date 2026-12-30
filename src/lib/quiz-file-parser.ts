import { parseQuizImport, type ParsedQuizImport } from "@/lib/quiz-engine";

export const MAX_QUIZ_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB
export const QUIZ_SUPPORTED_EXTENSIONS = [
  ".csv",
  ".docx",
  ".pdf",
  ".txt",
  ".md",
  ".json",
] as const;

export const SAMPLE_QUIZ_CSV = `\uFEFFquestion,option_a,option_b,option_c,option_d,answer,explanation,domain
"Giao thức nào dùng để mã hóa lưu lượng web an toàn?",HTTP,HTTPS,FTP,Telnet,B,"HTTPS sử dụng TLS/SSL để mã hóa dữ liệu truyền giữa trình duyệt và máy chủ.",Mạng máy tính
"Những phát biểu nào đúng về Amazon S3? (Chọn 2)",Lưu trữ đối tượng,Chỉ hỗ trợ SQL,Có Versioning,Gắn trực tiếp như ổ cứng OS,"A,C","Amazon S3 là dịch vụ object storage và hỗ trợ lưu nhiều phiên bản (Versioning).",AWS Storage
"Trong học tập theo phương pháp lặp lại ngắt quãng, mục tiêu chính là gì?",Học dồn 1 đêm,Tăng ghi nhớ dài hạn,Bỏ qua phần khó,Không cần ôn lại,B,"Spaced repetition củng cố trí nhớ dài hạn bằng cách ôn lại đúng thời điểm sắp quên.",Phương pháp học
`;

function getExtension(fileName: string): string {
  const lower = fileName.toLowerCase().trim();
  const idx = lower.lastIndexOf(".");
  return idx >= 0 ? lower.slice(idx) : "";
}

function inferQuizTitle(fileName?: string): string {
  if (!fileName) return "Bộ đề trắc nghiệm tải lên";
  const base = fileName.split(/[\\/]/).pop() || fileName;
  const cleaned = base
    .replace(/\.(csv|docx|pdf|txt|md|json)$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || "Bộ đề trắc nghiệm tải lên";
}

function normalizeHeader(raw: string): string {
  return raw
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[()]/g, "");
}

function stripDiacritics(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

function normalizeAnswerKeys(raw: string): string[] {
  const upper = raw.toUpperCase().trim();
  if (!upper) return [];
  // Remove common prefixes like "ANSWER:", "KEY:", "ĐÁP ÁN:"
  const stripped = upper.replace(/^(?:CORRECT\s*ANSWER|ANSWER|ANS|KEY|DAP\s*AN|ĐÁP\s*ÁN(?:\s*ĐÚNG)?)\s*[:=-]?\s*/i, "");
  // If compact letters like "AC" or "ABD"
  if (/^[A-F]{2,6}$/.test(stripped)) {
    return [...new Set(stripped.split(""))].sort();
  }
  const tokens = stripped.split(/[\s,;/|]+/).filter(Boolean);
  const keys = tokens
    .map((t) => {
      const m = t.match(/^([A-F])[.)]?$/);
      return m ? m[1] : null;
    })
    .filter((x): x is string => Boolean(x));
  return [...new Set(keys)].sort();
}

function detectDelimiter(text: string): "," | ";" {
  const firstLine = text.replace(/^\uFEFF/, "").split(/\r?\n/)[0] || "";
  let commas = 0;
  let semis = 0;
  let inQuotes = false;
  for (let i = 0; i < firstLine.length; i++) {
    const ch = firstLine[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === ",") commas++;
      else if (ch === ";") semis++;
    }
  }
  return semis > commas ? ";" : ",";
}

function tokenizeCsv(text: string, delimiter: "," | ";"): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const cleaned = text.replace(/^\uFEFF/, "");

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"') {
        if (next === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = "";
      i++;
    } else if (ch === "\n" || ch === "\r") {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

function matchCsvHeader(headerRaw: string): string | null {
  const h = stripDiacritics(normalizeHeader(headerRaw));
  if (["question", "cau_hoi", "noi_dung", "prompt", "q", "question_text"].includes(h)) {
    return "question";
  }
  if (["answer", "correct", "correct_answer", "correct_answers", "dap_an", "dap_an_dung", "key", "ans"].includes(h)) {
    return "answer";
  }
  if (["explanation", "giai_thich", "note", "ghi_chu", "ly_do", "rationale"].includes(h)) {
    return "explanation";
  }
  if (["domain", "topic", "chuong", "category", "phan", "section", "module"].includes(h)) {
    return "domain";
  }
  for (const letter of OPTION_LETTERS) {
    const lo = letter.toLowerCase();
    if (
      [lo, `option_${lo}`, `opt_${lo}`, `choice_${lo}`, `dap_an_${lo}`, `lua_chon_${lo}`].includes(h)
    ) {
      return `opt_${letter}`;
    }
  }
  return null;
}

export function parseQuizCsv(rawText: string, fallbackTitle = "Bộ đề nhập từ CSV"): ParsedQuizImport {
  if (!rawText || !rawText.trim()) {
    throw new Error("File CSV đang trống.");
  }
  const delimiter = detectDelimiter(rawText);
  const rows = tokenizeCsv(rawText, delimiter);
  if (rows.length < 2) {
    throw new Error("File CSV cần có dòng tiêu đề và ít nhất 1 dòng câu hỏi.");
  }

  const headers = rows[0].map(matchCsvHeader);
  const qIdx = headers.indexOf("question");
  const ansIdx = headers.indexOf("answer");
  const expIdx = headers.indexOf("explanation");
  const domIdx = headers.indexOf("domain");

  const optIndices: Array<{ letter: string; idx: number }> = [];
  for (const letter of OPTION_LETTERS) {
    const idx = headers.indexOf(`opt_${letter}`);
    if (idx >= 0) optIndices.push({ letter, idx });
  }

  if (qIdx < 0) {
    throw new Error(
      "Thiếu cột câu hỏi trong CSV. Hãy đặt tên cột là `question` hoặc `cau_hoi` (tải file mẫu CSV để xem chuẩn)."
    );
  }
  if (optIndices.length < 2) {
    throw new Error(
      "CSV cần ít nhất 2 cột lựa chọn đáp án (ví dụ: `option_a`, `option_b`, `option_c`, `option_d` hoặc `A`, `B`, `C`, `D`)."
    );
  }
  if (ansIdx < 0) {
    throw new Error(
      "Thiếu cột đáp án đúng trong CSV. Hãy thêm cột `answer` hoặc `dap_an` (ví dụ: B hoặc A,C)."
    );
  }

  const questions: Array<Record<string, unknown>> = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const qText = (r[qIdx] || "").trim();
    if (!qText) continue;

    const options: Record<string, string> = {};
    for (const { letter, idx } of optIndices) {
      const val = (r[idx] || "").trim();
      if (val) options[letter] = val;
    }

    if (Object.keys(options).length < 2) {
      throw new Error(`Dòng ${i + 1} trong CSV có ít hơn 2 đáp án.`);
    }

    const answer = normalizeAnswerKeys(r[ansIdx] || "");
    if (answer.length === 0) {
      throw new Error(`Dòng ${i + 1} trong CSV thiếu đáp án đúng hợp lệ (dùng A–F, ví dụ: B hoặc A,C).`);
    }

    const domain = domIdx >= 0 && r[domIdx]?.trim() ? r[domIdx].trim() : "General";
    const explanation = expIdx >= 0 && r[expIdx]?.trim() ? r[expIdx].trim() : "";

    questions.push({
      id: `Q${questions.length + 1}`,
      label: `Q${questions.length + 1}`,
      source: "csv",
      domain,
      questionType: answer.length > 1 ? "multi" : "single",
      question: qText,
      options,
      answer,
      explanation,
    });
  }

  if (questions.length === 0) {
    throw new Error("Không tìm thấy câu hỏi hợp lệ nào trong file CSV.");
  }

  return parseQuizImport(
    {
      title: fallbackTitle,
      description: `${questions.length} câu hỏi được nhập từ file CSV.`,
      questions,
    },
    fallbackTitle
  );
}

const DOMAIN_HEADER_RE = /^(?:#{1,3}\s+|(?:chương|phần|domain|topic|section|module)\s*[0-9IVXivx]*\s*[:.\-–—]\s*)(.+)$/i;
const QUESTION_START_RE = /^(?:câu(?:\s+hỏi)?|question|q)\s*(\d+)\s*[:.)\-–—]\s*(.*)$/i;
const NUM_QUESTION_RE = /^(\d{1,3})\s*[.)]\s+(.+)$/;
const OPTION_LINE_RE = /^([*✓✔]\s*)?([A-F])\s*[.):]\s+(.+)$/;
const ANSWER_LINE_RE = /^(?:đáp\s*án(?:\s*đúng)?|dap\s*an(?:\s*dung)?|correct\s*answers?|answers?|ans|key)\s*[:=\-–—]\s*(.+)$/i;
const EXPLAIN_LINE_RE = /^(?:giải\s*thích|giai\s*thich|explanation|rationale|lý\s*do|ly\s*do|note)\s*[:=\-–—]\s*(.+)$/i;

function splitInlineOptions(line: string): string[] {
  // Handle PDF lines containing two options side-by-side like "A. Foo   B. Bar"
  const parts = line.split(/\s{2,}(?=[*✓✔]?\s*[B-F]\s*[.):]\s+)/);
  return parts.length > 1 ? parts : [line];
}

export function parseQuizStructuredText(
  rawText: string,
  fallbackTitle = "Bộ đề tải lên từ tài liệu"
): ParsedQuizImport {
  const lines = rawText
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .split("\n");

  interface DraftQ {
    label: string;
    domain: string;
    stemLines: string[];
    options: Record<string, string>;
    markedAnswers: Set<string>;
    explicitAnswers: string[];
    explanationLines: string[];
    inExplanation: boolean;
    lastOptionKey: string | null;
  }

  let currentDomain = "General";
  const drafts: DraftQ[] = [];
  let current: DraftQ | null = null;

  const finalizeCurrent = () => {
    if (current) {
      drafts.push(current);
      current = null;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // 1. Check domain/section header (only when not mid-question stem or after options/answer)
    const qMatch = line.match(QUESTION_START_RE);
    if (qMatch) {
      finalizeCurrent();
      current = {
        label: `Q${qMatch[1]}`,
        domain: currentDomain,
        stemLines: qMatch[2].trim() ? [qMatch[2].trim()] : [],
        options: {},
        markedAnswers: new Set(),
        explicitAnswers: [],
        explanationLines: [],
        inExplanation: false,
        lastOptionKey: null,
      };
      continue;
    }

    const numMatch = line.match(NUM_QUESTION_RE);
    if (numMatch && (!current || current.explicitAnswers.length > 0 || Object.keys(current.options).length >= 2)) {
      finalizeCurrent();
      current = {
        label: `Q${numMatch[1]}`,
        domain: currentDomain,
        stemLines: [numMatch[2].trim()],
        options: {},
        markedAnswers: new Set(),
        explicitAnswers: [],
        explanationLines: [],
        inExplanation: false,
        lastOptionKey: null,
      };
      continue;
    }

    const domMatch = line.match(DOMAIN_HEADER_RE);
    if (domMatch && !line.match(ANSWER_LINE_RE) && !line.match(EXPLAIN_LINE_RE) && (!current || current.explicitAnswers.length > 0 || Object.keys(current.options).length >= 2)) {
      if (current) finalizeCurrent();
      currentDomain = domMatch[1].trim().slice(0, 60);
      continue;
    }

    if (!current) continue;

    // 2. Answer line
    const ansMatch = line.match(ANSWER_LINE_RE);
    if (ansMatch) {
      const parsedAns = normalizeAnswerKeys(ansMatch[1]);
      if (parsedAns.length > 0) {
        current.explicitAnswers = parsedAns;
      }
      current.inExplanation = false;
      current.lastOptionKey = null;
      continue;
    }

    // 3. Explanation line
    const expMatch = line.match(EXPLAIN_LINE_RE);
    if (expMatch) {
      current.explanationLines.push(expMatch[1].trim());
      current.inExplanation = true;
      current.lastOptionKey = null;
      continue;
    }

    // 4. Option lines (including inline split for PDF)
    const pieces = splitInlineOptions(line);
    let matchedAnyOpt = false;
    for (const piece of pieces) {
      const optMatch = piece.trim().match(OPTION_LINE_RE);
      if (optMatch) {
        const leadingMark = Boolean(optMatch[1]);
        const key = optMatch[2];
        let body = optMatch[3].trim();
        let trailingMark = false;
        if (/\s*(?:\[correct\]|\(correct\)|\(đúng\)|\[đúng\]|✓|✔|\*)\s*$/i.test(body)) {
          trailingMark = true;
          body = body
            .replace(/\s*(?:\[correct\]|\(correct\)|\(đúng\)|\[đúng\]|✓|✔|\*)\s*$/i, "")
            .trim();
        }
        current.options[key] = body;
        if (leadingMark || trailingMark) current.markedAnswers.add(key);
        current.lastOptionKey = key;
        current.inExplanation = false;
        matchedAnyOpt = true;
      }
    }
    if (matchedAnyOpt) continue;

    // 5. Continuation lines
    if (current.inExplanation) {
      current.explanationLines.push(line);
    } else if (current.lastOptionKey) {
      current.options[current.lastOptionKey] = `${current.options[current.lastOptionKey]} ${line}`.trim();
    } else {
      current.stemLines.push(line);
    }
  }
  finalizeCurrent();

  const validDrafts = drafts.filter(
    (d) => d.stemLines.join(" ").trim().length >= 3 && Object.keys(d.options).length >= 2
  );

  if (validDrafts.length === 0) {
    throw new Error(
      "Không nhận diện được câu hỏi trắc nghiệm nào. Định dạng chuẩn: `Câu 1: ...`, các dòng `A. ...`, `B. ...` và dòng `Đáp án: B` (hoặc dùng file mẫu CSV)."
    );
  }

  const questions: Array<Record<string, unknown>> = [];
  const missingAnswers: string[] = [];

  validDrafts.forEach((d, idx) => {
    const answer =
      d.explicitAnswers.length > 0
        ? d.explicitAnswers
        : [...d.markedAnswers].sort();
    if (answer.length === 0) {
      missingAnswers.push(d.label || `Q${idx + 1}`);
      return;
    }
    questions.push({
      id: `Q${idx + 1}`,
      label: d.label || `Q${idx + 1}`,
      source: "document",
      domain: d.domain || "General",
      questionType: answer.length > 1 ? "multi" : "single",
      question: d.stemLines.join(" ").trim(),
      options: d.options,
      answer,
      explanation: d.explanationLines.join(" ").trim(),
    });
  });

  if (missingAnswers.length > 0) {
    throw new Error(
      `Tìm thấy ${validDrafts.length} câu hỏi nhưng thiếu dòng đáp án ở: ${missingAnswers.slice(0, 6).join(", ")}${missingAnswers.length > 6 ? "..." : ""}. Vui lòng thêm dòng "Đáp án: A" (hoặc "Answer: A") dưới mỗi câu, hoặc tải file mẫu CSV.`
    );
  }

  return parseQuizImport(
    {
      title: fallbackTitle,
      description: `${questions.length} câu hỏi được trích xuất từ tài liệu.`,
      questions,
    },
    fallbackTitle
  );
}

export async function parseUploadedQuizFile(input: {
  buffer: Buffer;
  fileName: string;
  title?: string;
}): Promise<ParsedQuizImport> {
  if (!input.buffer || input.buffer.byteLength === 0) {
    throw new Error("File tải lên đang trống.");
  }
  if (input.buffer.byteLength > MAX_QUIZ_UPLOAD_BYTES) {
    throw new Error("File vượt quá giới hạn 4 MB. Vui lòng tách nhỏ file đề thi.");
  }

  const ext = getExtension(input.fileName);
  const title = (input.title || "").trim() || inferQuizTitle(input.fileName);

  if (ext === ".json") {
    const raw = JSON.parse(input.buffer.toString("utf8"));
    return parseQuizImport(raw, title);
  }

  if (ext === ".csv") {
    return parseQuizCsv(input.buffer.toString("utf8"), title);
  }

  if (ext === ".txt" || ext === ".md") {
    return parseQuizStructuredText(input.buffer.toString("utf8"), title);
  }

  if (ext === ".docx") {
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ buffer: input.buffer });
    const text = result.value || "";
    if (text.trim().length < 10) {
      throw new Error("File DOCX không có nội dung văn bản đọc được.");
    }
    return parseQuizStructuredText(text, title);
  }

  if (ext === ".pdf") {
    const { extractText } = await import("unpdf");
    const result = await extractText(new Uint8Array(input.buffer), { mergePages: true });
    const text = Array.isArray(result.text) ? result.text.join("\n") : String(result.text || "");
    if (text.trim().length < 10) {
      throw new Error(
        "Không trích xuất được chữ từ PDF này (có thể là file scan ảnh). Vui lòng dùng file PDF có văn bản, DOCX hoặc mẫu CSV."
      );
    }
    return parseQuizStructuredText(text, title);
  }

  throw new Error(
    "Định dạng file chưa hỗ trợ. Chỉ nhận .csv, .docx, .pdf, .txt, .md hoặc .json (tối đa 4 MB)."
  );
}
