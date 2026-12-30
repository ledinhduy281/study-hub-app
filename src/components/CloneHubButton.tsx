"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy } from "lucide-react";
import { useLang } from "@/components/LanguageProvider";

export function CloneHubButton({ hubId, isLoggedIn }: { hubId: string; isLoggedIn: boolean }) {
  const router = useRouter();
  const { t } = useLang();
  const [loading, setLoading] = useState(false);

  async function handleSave() {
    if (!isLoggedIn) {
      router.push("/login");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/templates/${hubId}/clone?type=hub`, { method: "POST" });
      const data = await res.json();
      if (res.ok && data.hub?.slug) {
        router.push(`/hubs/${data.hub.slug}`);
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      disabled={loading}
      onClick={handleSave}
      className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
    >
      <Copy className="h-3.5 w-3.5" />
      <span>{loading ? t.profile.saving : t.profile.saveToMine}</span>
    </button>
  );
}
