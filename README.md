# Study Hub Platform (`study-hub-app`)

Nền tảng multi-user cho phép **bất cứ ai** tự tạo lộ trình ôn thi chứng chỉ, chia lịch học tự động, theo dõi giáo án, luyện đề trắc nghiệm, chia sẻ trang công khai (`/u/[username]`), nhân bản Template, và quản trị hệ thống qua **Admin Dashboard** (`/admin`).

Phát triển theo mô hình **Spec-Driven Development (SDD)** với **Next.js (App Router + TypeScript) + Supabase (Auth, Postgres, RLS) + Vercel**.

## Tài liệu Spec (SDD)
- [CONSTITUTION.md](specs/CONSTITUTION.md) — Nguyên tắc kiến trúc, thiết kế, bảo mật & RBAC
- [SPEC.md](specs/001-study-hub-mvp/SPEC.md) — Personas, user stories & Acceptance Criteria (`AC-01`..`AC-16`)
- [ARCHITECTURE.md](specs/001-study-hub-mvp/ARCHITECTURE.md) — Dual-runtime repository pattern (`SupabaseStore` / `LocalJsonStore`)
- [DATA_MODEL.md](specs/001-study-hub-mvp/DATA_MODEL.md) — ERD Postgres & ma trận RLS
- [API_SPEC.md](specs/001-study-hub-mvp/API_SPEC.md) — Đặc tả toàn bộ API Route Handlers
- [ADMIN_SPEC.md](specs/001-study-hub-mvp/ADMIN_SPEC.md) — Đặc tả trang quản trị `/admin` & Audit Log
- [PLAN.md](specs/001-study-hub-mvp/PLAN.md) · [TASKS.md](specs/001-study-hub-mvp/TASKS.md)

## Chạy nhanh Local (không cần cấu hình Supabase)
Ứng dụng tự động chạy ở chế độ **Local Preview** (lưu vào `.local-data/db.json` kèm dữ liệu mẫu: 2 tài khoản, 3 template chính thức, 1 template chờ duyệt, lộ trình Data & AI và bộ đề DP-700 55 câu) khi chưa đặt biến môi trường Supabase:

```bash
npm install
npm run dev
```

Mở `http://localhost:3000`:
- `/` — Trang giới thiệu & template nổi bật
- `/dashboard` — Quản lý & tạo Study Hub mới (kèm Auto-Scheduler)
- `/hubs/data-ai-certifications-2027` — Workspace đầy đủ 4 tab (`Tổng quan`, `Lịch học`, `Giáo án`, `Trắc nghiệm`)
- `/templates` — Thư viện Template công khai & nút Clone 1 chạm
- `/u/duy` — Trang lộ trình công khai
- `/admin` — Trang quản trị hệ thống (đăng nhập mẫu: `duy@studyhub.local` = `admin`, `linh@studyhub.local` = `user`)

## Kết nối Supabase & Deploy lên Vercel
1. Tạo project tại [Supabase](https://supabase.com), mở SQL Editor và chạy:
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/seed.sql` (tùy chọn dữ liệu mẫu)
2. Sao chép `.env.example` → `.env.local` và điền:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=xxx
   SUPABASE_SERVICE_ROLE_KEY=xxx
   ```
   Khi 2 biến `NEXT_PUBLIC_SUPABASE_*` được cấu hình, chế độ Local Preview (`/api/auth/local`) **tự động bị khóa (`403`)** và ứng dụng chuyển sang Supabase Auth + Postgres + RLS.
3. Import repo này vào [Vercel](https://vercel.com), khai báo cùng các biến môi trường và nhấn **Deploy**.

## Kiểm thử
```bash
npm test
npx tsc --noEmit
npm run build
```
