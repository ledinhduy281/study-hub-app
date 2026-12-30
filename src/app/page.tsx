import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  CloudCog,
  Globe,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { listTemplates } from "@/lib/data/repository";
import { getCurrentUser } from "@/lib/auth/session";

export default async function HomePage() {
  const [templates, user] = await Promise.all([
    listTemplates({ includeAllStatuses: false }),
    getCurrentUser(),
  ]);
  const featured = templates.slice(0, 3);

  const features = [
    {
      icon: CalendarClock,
      title: "Auto-Scheduler thông minh",
      desc: "Chỉ cần nhập ngày bắt đầu, số giờ mỗi ngày, ngày nghỉ và hạn thi — hệ thống tự phân bổ lịch học theo deadline.",
    },
    {
      icon: ClipboardCheck,
      title: "Trắc nghiệm & Thi thử tính giờ",
      desc: "Hỗ trợ câu hỏi đơn/nhiều đáp án, Case Study, code block, giải thích chi tiết và import file JSON đề thi riêng.",
    },
    {
      icon: CloudCog,
      title: "Tài khoản & Đồng bộ đa thiết bị",
      desc: "Kiến trúc Supabase Auth + Postgres + RLS sẵn sàng chạy production trên Vercel cho nhiều người dùng độc lập.",
    },
    {
      icon: Globe,
      title: "Trang công khai & Nhân bản 1 chạm",
      desc: "Chia sẻ lộ trình của bạn qua /u/username và cho phép bạn bè clone template về tự học ngay.",
    },
    {
      icon: ShieldCheck,
      title: "Trang Admin & Audit Log",
      desc: "Quản trị người dùng/role, duyệt template cộng đồng, gắn nổi bật và ghi nhận nhật ký bất biến.",
    },
    {
      icon: Sparkles,
      title: "Spec-Driven Development",
      desc: "Toàn bộ sản phẩm phát triển từ Constitution, Product Spec, Data Model/RLS đến Acceptance Criteria & unit test.",
    },
  ];

  return (
    <div className="flex flex-col gap-12 sm:gap-16">
      <section className="pt-4 sm:pt-8">
        <span className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-semibold text-[var(--muted)]">
          <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
          <span>Self-Serve Certification &amp; Study Roadmap Platform</span>
        </span>

        <h1 className="mt-4 text-3xl sm:text-5xl font-bold tracking-tight leading-[1.12] max-w-3xl text-[var(--text)]">
          Tự tạo trang lộ trình ôn thi sạch đẹp cho bất kỳ chứng chỉ nào.
        </h1>
        <p className="mt-4 text-base sm:text-lg text-[var(--muted)] max-w-2xl leading-relaxed">
          Quản lý nhiều kỳ thi cùng lúc, tự động chia lịch học, ghi chú giáo án, luyện đề trắc nghiệm tính giờ và chia sẻ link công khai cho bạn bè nhân bản về dùng.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link
            href={user ? "/dashboard" : "/login"}
            className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold"
          >
            <span>{user ? "Vào Hub của tôi" : "Bắt đầu miễn phí"}</span>
            <ArrowRight className="h-4 w-4" strokeWidth={1.8} />
          </Link>
          <Link
            href="/templates"
            className="btn-secondary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold"
          >
            <span>Khám phá Template</span>
          </Link>
          <Link
            href="/u/duy"
            className="btn-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-[var(--muted)]"
          >
            <span>Xem lộ trình mẫu (/u/duy)</span>
          </Link>
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {features.map((f) => {
          const Icon = f.icon;
          return (
            <div key={f.title} className="surface-card p-5 flex flex-col gap-3">
              <span
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border"
                style={{
                  background: "var(--accent-soft)",
                  color: "var(--accent)",
                  borderColor: "color-mix(in srgb, var(--accent) 20%, transparent)",
                }}
              >
                <Icon className="h-5 w-5" strokeWidth={1.7} />
              </span>
              <h2 className="text-[15.5px] font-bold tracking-tight text-[var(--text)]">{f.title}</h2>
              <p className="text-[13.5px] text-[var(--muted)] leading-relaxed">{f.desc}</p>
            </div>
          );
        })}
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Template lộ trình nổi bật</h2>
            <p className="text-sm text-[var(--muted)] mt-1">
              Chọn mẫu có sẵn và nhân bản về tài khoản chỉ với 1 cú nhấp chuột.
            </p>
          </div>
          <Link href="/templates" className="text-sm font-semibold text-[var(--accent)] hover:underline inline-flex items-center gap-1">
            <span>Xem tất cả template</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {featured.map((tpl) => (
            <article key={tpl.id} className="surface-card p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-bold uppercase tracking-wide bg-[var(--surface-2)] text-[var(--muted)]">
                  {tpl.category}
                </span>
                <span className="text-xs font-semibold text-[var(--muted)] tabular">
                  {tpl.cloneCount} lượt clone
                </span>
              </div>
              <h3 className="text-[15.5px] font-bold tracking-tight leading-snug">{tpl.title}</h3>
              <p className="text-[13.5px] text-[var(--muted)] leading-relaxed flex-1">{tpl.description}</p>
              <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between text-xs text-[var(--muted)]">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                  {tpl.examCount} kỳ thi · {tpl.totalHours}h
                </span>
                <Link href="/templates" className="font-semibold text-[var(--accent)] hover:underline">
                  Dùng mẫu này
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
