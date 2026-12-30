# API Specification — `001-study-hub-mvp`

All routes return JSON with consistent error envelopes `{ "error": string, "details"?: unknown }`.

## 1. Auth & Session
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/local` | Local mode only | Switch active demo profile (`{ email }` or `{ action: "logout" }`). Returns `403` when Supabase env vars are configured. |

## 2. Study Hubs
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/hubs` | User | List hubs owned by current user (or all for admin when `?scope=all`). |
| `POST` | `/api/hubs` | User | Create a new Study Hub with optional exams & automatic schedule generation. Validates via Zod (`201`). |
| `GET` | `/api/hubs/[id]` | Owner / Public / Admin | Retrieve full hub aggregate (exams, schedule days/tasks, curriculum domains, embedded quizzes). |
| `PATCH` | `/api/hubs/[id]` | Owner / Admin | Update hub settings (`title`, `description`, `isPublic`, `weekdayHours`, `weekendHours`, `restRanges`) or exam metadata/result (`examUpdate`) or add exam (`newExam`). |
| `DELETE` | `/api/hubs/[id]` | Owner / Admin | Delete hub (`200`). |

## 3. Schedule & Curriculum
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/hubs/[id]/schedule` | Owner / Admin | Re-run deterministic Auto-Scheduler preserving completed task flags where possible. |
| `PATCH` | `/api/hubs/[id]/schedule` | Owner / Admin | Toggle task `isDone` (`{ action: "toggle_task", taskId, isDone }`) or add manual task (`{ action: "add_task", date, examId, title, hours, resourceUrl }`). |
| `PATCH` | `/api/hubs/[id]/curriculum` | Owner / Admin | Toggle lesson `done`, update domain `note`, or add custom domain (`{ action: "add_domain", ... }`). |

## 4. Quizzes
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/quizzes` | User / Public | List accessible quiz banks (optional `?hubId=`). |
| `POST` | `/api/quizzes` | User | Create or import a JSON question bank (Zod-validated by `quiz-engine.ts`). Returns `201`. |
| `POST` | `/api/quizzes/[id]/attempt` | User | Persist practice answer (`answer`), retry (`clear_answer`), bookmark toggle (`bookmark`), reset (`reset`), or timed mock exam submission (`exam_submit`). |

## 5. Templates & Cloning
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/templates` | Public | List `published` templates (supports `?q=` search and `?category=`). |
| `POST` | `/api/templates/[id]/clone` | User | Clone a `published` template (or a public hub via `?type=hub`) into the current user's hubs with auto-generated schedule. Increments `cloneCount`. |

## 6. Admin API (Strict `requireAdmin()` → `401` / `403`)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/admin/overview` | Admin | System KPIs, category distribution, and 20 most recent `audit_logs`. |
| `GET` | `/api/admin/users` | Admin | List all user profiles with hub counts (supports `?q=`, `?role=`, `?status=`). |
| `PATCH` | `/api/admin/users` | Admin | Update user `role` (`user`\|`admin`) or `status` (`active`\|`suspended`). Writes `audit_logs`. Prevents admin from self-suspending. |
| `GET` | `/api/admin/templates` | Admin | List all templates regardless of status (`draft`, `pending`, `published`, `archived`). |
| `POST` | `/api/admin/templates` | Admin | Create a new official template. Writes `audit_logs`. |
| `PATCH` | `/api/admin/templates` | Admin | Moderate template (`status`, `isFeatured`, `title`, `description`). Writes `audit_logs`. |
| `DELETE` | `/api/admin/templates` | Admin | Delete template by `?id=`. Writes `audit_logs`. |
