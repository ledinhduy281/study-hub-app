"use client";

import { createContext, useContext, useState } from "react";
import { useRouter } from "next/navigation";
import { LANG_COOKIE, MESSAGES, type Lang } from "@/lib/i18n/messages";

interface LanguageContextValue {
  lang: Lang;
  setLang: (next: Lang) => void;
  t: (typeof MESSAGES)[Lang];
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: "vi",
  setLang: () => {},
  t: MESSAGES.vi,
});

export function LanguageProvider({
  initialLang,
  children,
}: {
  initialLang: Lang;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [lang, setLangState] = useState<Lang>(initialLang);

  function setLang(next: Lang) {
    setLangState(next);
    document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = next;
    router.refresh();
  }

  return (
    <LanguageContext.Provider value={{ lang, setLang, t: MESSAGES[lang] }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLang() {
  return useContext(LanguageContext);
}

export function LanguageToggle() {
  const { lang, setLang, t } = useLang();
  const next: Lang = lang === "vi" ? "en" : "vi";

  return (
    <button
      type="button"
      onClick={() => setLang(next)}
      title={t.nav.langTitle}
      aria-label={t.nav.langTitle}
      className="btn-secondary inline-flex h-9 items-center justify-center rounded-xl px-2.5 text-xs font-bold tracking-wide text-[var(--text)] shrink-0 cursor-pointer"
    >
      {lang === "vi" ? "VI" : "EN"}
    </button>
  );
}
