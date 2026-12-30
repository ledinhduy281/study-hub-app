# Data Model & RLS Policy Matrix — `001-study-hub-mvp`

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
  profiles ||--o{ study_hubs : owns
  profiles ||--o{ templates : creates
  profiles ||--o{ quiz_banks : owns
  profiles ||--o{ quiz_progress : tracks
  profiles ||--o{ audit_logs : performs
  study_hubs ||--o{ exams : contains
  study_hubs ||--o{ schedule_days : schedules
  study_hubs ||--o{ curriculum_domains : organizes
  study_hubs ||--o{ quiz_banks : embeds
  exams ||--o{ schedule_tasks : targets
  exams ||--o{ curriculum_domains : maps_to
  schedule_days ||--o{ schedule_tasks : contains
  quiz_banks ||--o{ quiz_progress : records
```

## 2. Tables (`public` schema)

### `profiles`
| Column | Type | Notes |
|---|---|---|
| `id` | `uuid PK` | References `auth.users(id) ON DELETE CASCADE` |
| `username` | `text UNIQUE NOT NULL` | URL handle for `/u/[username]` |
| `display_name` | `text NOT NULL` | Full display name |
| `email` | `text NOT NULL` | Synced from auth |
| `role` | `text NOT NULL DEFAULT 'user'` | CHECK `IN ('user','admin')` |
| `status` | `text NOT NULL DEFAULT 'active'` | CHECK `IN ('active','suspended')` |
| `bio` | `text DEFAULT ''` | Short profile description |
| `created_at` | `timestamptz DEFAULT now()` | |

### `study_hubs`
| Column | Type | Notes |
|---|---|---|
| `id` | `uuid PK DEFAULT gen_random_uuid()` | |
| `owner_id` | `uuid NOT NULL REFERENCES profiles(id)` | Owner |
| `slug` | `text NOT NULL` | Unique per owner `(owner_id, slug)` or global slug |
| `title` | `text NOT NULL` | Hub display title |
| `description` | `text DEFAULT ''` | Summary |
| `category` | `text NOT NULL DEFAULT 'data-ai'` | Category tag |
| `start_date` | `date NOT NULL` | Schedule start |
| `weekday_hours` | `numeric(4,2) NOT NULL DEFAULT 3` | |
| `weekend_hours` | `numeric(4,2) NOT NULL DEFAULT 5` | |
| `rest_ranges` | `jsonb NOT NULL DEFAULT '[]'` | `[{ start, end, label }]` |
| `is_public` | `boolean NOT NULL DEFAULT false` | Visible on `/u/[username]` |
| `cloned_from_template_id` | `uuid NULL` | Source template reference |
| `created_at`, `updated_at` | `timestamptz` | |

### `exams`
| Column | Type | Notes |
|---|---|---|
| `id` | `uuid PK` | |
| `hub_id` | `uuid NOT NULL REFERENCES study_hubs(id) ON DELETE CASCADE` | |
| `code` | `text NOT NULL` | e.g., `DP`, `DE`, `CF` |
| `name` | `text NOT NULL` | |
| `tag` | `text NOT NULL` | e.g., `DP-700` |
| `color` | `text NOT NULL DEFAULT '#0F766E'` | Hex color |
| `exam_date` | `date NOT NULL` | |
| `exam_time` | `text NULL` | e.g., `09:00 sáng`, `16:00–18:15` |
| `location_name` | `text NULL` | Venue name & address |
| `map_url` | `text NULL` | Google Maps URL |
| `mode` | `text NOT NULL DEFAULT 'online'` | CHECK `IN ('online','center')` |
| `est_hours` | `numeric(5,2) NOT NULL DEFAULT 20` | Target study hours |
| `result` | `text NULL` | CHECK `IN ('pass','fail') OR NULL` |
| `links` | `jsonb NOT NULL DEFAULT '[]'` | `[{ label, url }]` |
| `is_past` | `boolean NOT NULL DEFAULT false` | |

### `schedule_days` & `schedule_tasks`
- `schedule_days`: `id`, `hub_id`, `date`, `day_type ('study'|'rest'|'exam')`, `exam_id NULL`, `rest_label NULL`, `note NULL`, UNIQUE `(hub_id, date)`.
- `schedule_tasks`: `id`, `day_id`, `hub_id`, `exam_id`, `title`, `hours`, `resource_url NULL`, `tip NULL`, `is_done boolean DEFAULT false`, `position int DEFAULT 0`.

### `curriculum_domains`
- `id`, `hub_id`, `exam_id`, `title`, `resource_url NULL`, `resource_label NULL`, `lab_description NULL`, `lessons jsonb` (`[{ id, label, done }]`), `note text DEFAULT ''`, `position int DEFAULT 0`.

### `quiz_banks` & `quiz_progress`
- `quiz_banks`: `id`, `owner_id`, `hub_id NULL`, `title`, `description`, `source_url NULL`, `pass_threshold int DEFAULT 70`, `case_studies jsonb`, `questions jsonb`, `is_public boolean DEFAULT false`, `created_at`.
- `quiz_progress`: `id`, `quiz_id`, `user_id`, `answers jsonb`, `wrong_ids jsonb`, `bookmarks jsonb`, `exam_attempts jsonb`, `updated_at`, UNIQUE `(quiz_id, user_id)`.

### `templates`
- `id`, `slug UNIQUE`, `author_id REFERENCES profiles(id)`, `title`, `description`, `category`, `difficulty`, `total_hours`, `exam_count`, `status ('draft'|'pending'|'published'|'archived')`, `is_featured boolean DEFAULT false`, `is_official boolean DEFAULT false`, `clone_count int DEFAULT 0`, `payload jsonb`, `created_at`, `updated_at`.

### `audit_logs`
- `id`, `actor_id REFERENCES profiles(id)`, `actor_email text`, `action text`, `target_type text`, `target_id text`, `metadata jsonb`, `created_at timestamptz DEFAULT now()`.

## 3. Supabase RLS Policy Matrix

Helper function: `public.is_admin()` returns `EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin' AND status = 'active')`.

| Table | `SELECT` | `INSERT` | `UPDATE` | `DELETE` |
|---|---|---|---|---|
| `profiles` | Public basic profile (non-sensitive cols or all for self/admin) | Trigger only | Self (`bio`, `display_name`) or Admin (all) | Admin only |
| `study_hubs` | Owner, Admin, or `is_public = true` | Authenticated active user (`owner_id = auth.uid()`) | Owner or Admin | Owner or Admin |
| `exams`, `schedule_days`, `schedule_tasks`, `curriculum_domains` | Owner of parent hub, Admin, or parent hub is public | Owner of parent hub or Admin | Owner of parent hub or Admin | Owner of parent hub or Admin |
| `quiz_banks` | Owner, Admin, `is_public = true`, or parent hub is public | Authenticated active user | Owner or Admin | Owner or Admin |
| `quiz_progress` | Self (`user_id = auth.uid()`) or Admin | Self | Self | Self or Admin |
| `templates` | `status = 'published'`, Author, or Admin | Authenticated active user (`status IN ('draft','pending')`) or Admin | Author (own draft) or Admin | Author (own draft) or Admin |
| `audit_logs` | Admin only | Admin only (or server trigger) | Never (immutable) | Never (immutable) |
