import type { Lang } from "@/lib/i18n/messages";

export type CategoryId =
  | "medicine"
  | "data-ai"
  | "cloud"
  | "language"
  | "software"
  | "business"
  | "academic"
  | "general";

export interface CategoryDef {
  id: CategoryId;
  vi: string;
  en: string;
}

export const CATEGORIES: CategoryDef[] = [
  { id: "medicine", vi: "Y khoa & Sức khỏe", en: "Medicine & Health" },
  { id: "data-ai", vi: "Dữ liệu & AI", en: "Data & AI" },
  { id: "cloud", vi: "Điện toán đám mây", en: "Cloud" },
  { id: "language", vi: "Ngoại ngữ", en: "Languages" },
  { id: "software", vi: "Lập trình", en: "Software" },
  { id: "business", vi: "Kinh doanh & Tài chính", en: "Business & Finance" },
  { id: "academic", vi: "Học thuật & Đại học", en: "Academic & University" },
  { id: "general", vi: "Kỹ năng & Tự học", en: "General Self-Study" },
];

export const CATEGORY_IDS = new Set<string>(CATEGORIES.map((c) => c.id));

export function getCategoryLabel(categoryId: string, lang: Lang): string {
  const found = CATEGORIES.find((c) => c.id === categoryId);
  if (found) return lang === "en" ? found.en : found.vi;
  return categoryId;
}
