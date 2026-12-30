# Admin Dashboard Specification — `001-study-hub-mvp`

**Route:** `/admin`  
**Access:** `role === 'admin' && status === 'active'` (server-enforced in `src/app/admin/page.tsx` and `/api/admin/**`).

## 1. Access Control Behavior
- Unauthenticated visitors in Supabase mode are redirected to `/login?next=/admin`.
- Authenticated non-admin (`role = 'user'`) or suspended users see a clean `403 — Không có quyền truy cập` panel with a button back to `/dashboard` and `/login`.
- Every `/api/admin/**` call independently verifies `requireAdmin()` and returns HTTP `401` or `403`.

## 2. Tabs & Workflows

### Tab 1 — Tổng quan hệ thống (Overview)
- **KPI Strip (5 cards):**
  - Tổng người dùng (`totalUsers`, active count)
  - Study Hubs đang hoạt động (`totalHubs`, public count)
  - Template đã xuất bản (`publishedTemplates`, pending moderation count)
  - Tổng lượt nhân bản (`totalClones`)
  - Bộ đề trắc nghiệm (`totalQuizzes`, total questions)
- **Phân bổ Template theo danh mục:** Horizontal progress bars (`Data & AI`, `Cloud`, `Language`, `Software`).
- **Hoạt động gần đây:** Latest 8 audit log entries with relative timestamp, actor, action pill, and target.

### Tab 2 — Quản lý người dùng (Users & Roles)
- Search input (name, email, username) + Role filter (`all`, `admin`, `user`) + Status filter (`all`, `active`, `suspended`).
- Table columns: Người dùng (`displayName`, `@username`, `email`), Số Hub, Vai trò (inline select `user`/`admin`), Trạng thái (pill `Hoạt động`/`Tạm khóa`), Hành động (`Khóa`/`Mở khóa`).
- Safety guard: Cannot suspend or demote the currently signed-in admin account to prevent accidental lockout.
- Every mutation persists immediately and writes an immutable `audit_logs` record.

### Tab 3 — Kiểm duyệt & Template (Templates & Moderation)
- Status filter pills: `Tất cả`, `Chờ duyệt` (`pending`), `Đã xuất bản` (`published`), `Bản nháp` (`draft`), `Đã lưu trữ` (`archived`).
- Actions per template:
  - `Duyệt & Xuất bản` (`pending`/`draft` → `published`)
  - `Lưu trữ` (`published` → `archived`)
  - `Khôi phục` (`archived` → `draft`)
  - `Nổi bật` toggle (`isFeatured`)
  - `Xóa` (with confirmation)
- `+ Tạo Template chính thức` modal: title, category, difficulty, description, sample exams (JSON or quick preset) → immediately creates an official `published` template and writes an `audit_logs` entry.

### Tab 4 — Nhật ký hệ thống (Audit Log)
- Chronological read-only table of all admin mutations: `Thời gian`, `Người thực hiện`, `Hành động`, `Đối tượng`, `Chi tiết`.
- Filter by action prefix (`user.`, `template.`).
- Zero edit/delete controls (immutable audit trail per Constitution Article IV).
