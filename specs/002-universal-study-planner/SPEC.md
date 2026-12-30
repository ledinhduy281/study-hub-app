# Spec 002 — Universal Self-Study Planner & Document-to-Schedule Parser

**Status:** Approved for implementation  
**Feature ID:** `002-universal-study-planner`  
**Constraint:** **\$0 Cost** — No paid LLM APIs. All document parsing is deterministic and runs in pure JavaScript on Node/Serverless.

## 1. Problem Statement
Version 001 focused heavily on IT certification exams across only 4 categories (`data-ai`, `cloud`, `language`, `software`). Users outside tech—such as **doctors reading clinical guidelines**, **university students revising textbooks**, and **self-learners reading books or PDFs**—need a simple way to:
1. Categorize any learning topic across universal fields.
2. Upload a syllabus/document (`.pdf`, `.docx`, `.md`, `.txt`, `.csv`) or paste a Table of Contents and automatically turn it into a structured, editable study schedule without needing an exam.
3. Track progress using calm, non-exam terminology (`Mục tiêu hoàn thành` / `Target date`, `Đã hoàn thành` / `Completed`) instead of `"Chứng chỉ đạt"` / `"Ngày thi"`.

## 2. Personas
- **Doctor / Clinician:** Reads updated clinical guidelines (e.g., AHA/ESC/ADA/Bộ Y tế PDFs) over 30 days between shifts; wants clear chapter milestones without certification wording.
- **University Student:** Uploads a course syllabus (`.docx` or pasted outline) and distributes chapters evenly before midterms or personal deadlines.
- **Self-Learner:** Pastes a book's Table of Contents or Markdown notes and picks a comfortable daily pace (`light` / `normal` / `deep`).
- **Exam Prep Learner (Existing):** Continues using the full exam workflow with venue maps, exam times, and DP-700 / JSON mock quizzes.

## 3. Universal Categories (8)
Canonical IDs shared across Dashboard, Templates, Admin, and APIs:
1. `medicine` — Y khoa & Sức khỏe / Medicine & Health
2. `data-ai` — Dữ liệu & AI / Data & AI
3. `cloud` — Điện toán đám mây / Cloud
4. `language` — Ngoại ngữ / Languages
5. `software` — Lập trình / Software
6. `business` — Kinh doanh & Tài chính / Business & Finance
7. `academic` — Học thuật & Đại học / Academic & University
8. `general` — Kỹ năng & Tự học / General Self-Study

## 4. Document-to-Study-Plan Parser (\$0 Deterministic)
- **Endpoint:** `POST /api/documents/parse` (authenticated via `requireUser()`).
- **Supported inputs:**
  - `multipart/form-data` file upload (max **4 MB** for Vercel Serverless payload safety): `.pdf` (`unpdf`), `.docx` (`mammoth`), `.md`, `.txt`, `.csv`.
  - `application/json`: `{ text, title?, pace? }`.
- **Extraction rules:**
  - Detects Markdown headings (`#`, `##`, `###`), VI/EN chapter markers (`Chương`, `Phần`, `Bài`, `Mục`, `Chuyên đề`, `Tuần`, `Chapter`, `Part`, `Section`, `Module`, `Unit`, `Week`, `Lesson`, `Topic`), numbered headings (`1. Title`), sub-numbered items (`1.1 Subtopic`), and bullets (`-`, `*`, `•`).
  - Strips TOC dot leaders and trailing page numbers (`..... 12`).
  - Falls back cleanly to balanced page-range or paragraph chunks when a file has no clear headings (e.g., unstructured PDFs).
  - Caps output to **1–30 sections** and **≤12 lessons per section**.
  - Estimates hours per section from study pace (`light`, `normal`, `deep`), rounded to `0.5h` and clamped between **`0.5h` and `12h`**.
- **Output:** Editable preview of sections (`title`, `lessons`, `estHours`) + `totalHours` + `sourceType` + `usedFallback`.

## 5. Non-Exam Self-Study Mode (`code === "GOAL"`)
- Plans created via **Tự học theo tài liệu** / **Study from a Document** store each goal item with `code: "GOAL"` and attach extracted chapters directly into `curriculum_domains`, driving `generateSchedule()`.
- When all exams in a hub have `code === "GOAL"`, `HubWorkspace` switches key labels to self-study wording:
  - `Chứng chỉ đạt` / `Exams passed` → `Đã hoàn thành` / `Completed`
  - `Lịch thi & kết quả` / `Exams & results` → `Mục tiêu & tiến độ` / `Goals & progress`
  - `Ngày thi` / `Exam day` → `Mục tiêu hoàn thành` / `Target date`
  - `Chưa thi` / `Đạt` / `Chưa đạt` → `Đang học` / `Hoàn thành` / `Cần ôn thêm`

## 6. Acceptance Criteria
- **AC-18:** All 8 universal categories appear consistently in `/templates`, Create Plan modal, Admin create-template modal, and category filters in both VI and EN.
- **AC-19:** `POST /api/documents/parse` rejects unauthenticated requests (`401`), unsupported extensions (`400`), empty payloads (`400`), and files > 4 MB (`400`/`413`) with clear bilingual error messages.
- **AC-20:** Deterministic parser accurately extracts chapters/lessons from Markdown, Vietnamese/English TOCs, numbered outlines, and unstructured text fallback, scaling `estHours` by pace (`light < normal < deep`) clamped to `0.5–12h` with `1–30` sections.
- **AC-21:** Users can create a self-study plan from parsed chapters (`code: "GOAL"`) and see those chapters reflected both in the Syllabus tab and in the auto-generated daily schedule without exam jargon.
- **AC-22:** Official medical self-study template `noi-khoa-guideline-30-ngay` is seeded with `cloneCount: 0` (no fake counters) and publicly viewable at `/templates/noi-khoa-guideline-30-ngay` without logging in.
