import type { StudyHubDetail } from "@/types/domain";

export interface CertPracticeSource {
  id: "certsafari" | "examprepper";
  name: string;
  url: string;
  badge: string;
  summaryVi: string;
  summaryEn: string;
  examHints: string[];
}

export interface CertRecommendationsResult {
  isCertHub: boolean;
  vendorLabel: string;
  sources: CertPracticeSource[];
}

const CERTSAFARI_VENDORS: Array<{
  label: string;
  url: string;
  keywords: RegExp;
}> = [
  {
    label: "AWS",
    url: "https://www.certsafari.com/aws/",
    keywords: /\b(aws|amazon|saa|sap|clf|dea|dva|soa|scs|mls|mla|aif|dop|ans|pas)\b/i,
  },
  {
    label: "Microsoft Azure / Fabric",
    url: "https://www.certsafari.com/azure/",
    keywords: /\b(azure|microsoft|fabric|dp-\d+|az-\d+|ai-\d+|pl-\d+|sc-\d+|ms-\d+)\b/i,
  },
  {
    label: "Databricks",
    url: "https://www.certsafari.com/databricks/",
    keywords: /\b(databricks|lakehouse|de\s*pro|de\s*assoc|spark\s*dev)\b/i,
  },
  {
    label: "Google Cloud",
    url: "https://www.certsafari.com/google/",
    keywords: /\b(gcp|google\s*cloud|pca|pde|ace|cloud\s*architect)\b/i,
  },
  {
    label: "Snowflake",
    url: "https://www.certsafari.com/snowflake/",
    keywords: /\b(snowflake|snowpro|cof-[a-z]\d+)\b/i,
  },
  {
    label: "Anthropic / Claude",
    url: "https://www.certsafari.com/anthropic/",
    keywords: /\b(claude|anthropic|ccdv|ccar)\b/i,
  },
];

export function getCertPracticeRecommendations(
  hub: Pick<StudyHubDetail, "title" | "category" | "exams">
): CertRecommendationsResult {
  const realExams = hub.exams.filter((e) => e.code !== "GOAL");
  const isCertHub = realExams.length > 0;

  if (!isCertHub) {
    return {
      isCertHub: false,
      vendorLabel: "",
      sources: [],
    };
  }

  const haystack = [
    hub.title,
    ...realExams.flatMap((e) => [e.name, e.code, e.tag]),
  ]
    .filter(Boolean)
    .join(" ");

  const matched = CERTSAFARI_VENDORS.find((v) => v.keywords.test(haystack));
  const examHints = [
    ...new Set(
      realExams
        .map((e) => (e.code && e.code !== "CUSTOM" ? e.code : e.tag || e.name))
        .filter(Boolean)
    ),
  ].slice(0, 4);

  const vendorLabel = matched?.label || "Certification";

  return {
    isCertHub: true,
    vendorLabel,
    sources: [
      {
        id: "certsafari",
        name: "CertSafari",
        url: matched?.url || "https://www.certsafari.com/",
        badge: matched ? `${matched.label} · Free` : "Free Practice",
        summaryVi:
          "Ngân hàng câu hỏi sát blueprint chính thức, có giải thích chi tiết và không cần tạo tài khoản.",
        summaryEn:
          "Free exam-style practice questions aligned with official blueprints, with explanations and no signup.",
        examHints,
      },
      {
        id: "examprepper",
        name: "ExamPrepper",
        url: "https://www.examprepper.co/",
        badge: "Simulator · Free",
        summaryVi:
          "Mô phỏng thi thử theo mã chứng chỉ (AWS, Azure, CompTIA...) — nên đối chiếu lại với docs chính thức.",
        summaryEn:
          "Free timed exam simulator by certification code (AWS, Azure, CompTIA...) — cross-check with official docs.",
        examHints,
      },
    ],
  };
}
