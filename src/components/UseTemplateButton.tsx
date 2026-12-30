"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy } from "lucide-react";
import { useLang } from "@/components/LanguageProvider";

export function UseTemplateButton({
  templateId,
  slug,
  isLoggedIn,
}: {
  templateId: string;
  slug: string;
  isLoggedIn: boolean;
}) {
  const router = useRouter();
  const { t } = useLang();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isLoggedIn) {
    return (
      <Link
        href={`/login?next=/templates/${encodeURIComponent(slug)}`}
        className="btn-primary inline-flex items-center justify-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-semibold"
      >
        <Copy className="h-4 w-4" />
        <span>{t.tplDetail.signInToUse}</span>
      </Link>
    );
  }

  async function handleUse() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/templates/${templateId}/clone`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t.templates.error);
      router.push(`/hubs/${data.hub.slug}`);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.templates.error);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        disabled={loading}
        onClick={handleUse}
        className="btn-primary inline-flex items-center justify-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-semibold cursor-pointer"
      >
        <Copy className="h-4 w-4" />
        <span>{loading ? t.templates.creating : t.templates.useBtn}</span>
      </button>
      {error && <span className="text-xs text-[var(--danger)]">{error}</span>}
    </div>
  );
}
