import dp700Raw from "@/lib/data/dp700-bank.json";
import { parseQuizImport } from "@/lib/quiz-engine";
import { generateSchedule } from "@/lib/scheduler";
import type {
  AuditLog,
  CurriculumDomain,
  Exam,
  Profile,
  QuizBank,
  QuizProgress,
  ScheduleDay,
  StudyHub,
  StudyTemplate,
} from "@/types/domain";

export interface LocalDbSchema {
  version: number;
  profiles: Profile[];
  hubs: StudyHub[];
  exams: Exam[];
  days: ScheduleDay[];
  domains: CurriculumDomain[];
  quizzes: QuizBank[];
  quizProgress: QuizProgress[];
  templates: StudyTemplate[];
  auditLogs: AuditLog[];
}

export function buildSeedDb(): LocalDbSchema {
  const now = "2026-12-30T06:00:00.000Z";

  const profiles: Profile[] = [
    {
      id: "user-duy",
      username: "duy",
      displayName: "Lê Đình Duy",
      email: "duy@studyhub.local",
      role: "admin",
      status: "active",
      bio: "Data & AI Engineer · Chinh phục chuỗi chứng chỉ Databricks, Microsoft Fabric, Claude & ClickHouse 2027.",
      createdAt: "2026-12-20T08:00:00.000Z",
    },
    {
      id: "user-linh",
      username: "linh",
      displayName: "Nguyễn Khánh Linh",
      email: "linh@studyhub.local",
      role: "user",
      status: "active",
      bio: "Cloud & Analytics Learner · Đang ôn AWS SAA & IELTS.",
      createdAt: "2026-12-26T09:30:00.000Z",
    },
  ];

  const mainHubId = "hub-data-ai-2027";
  const hubs: StudyHub[] = [
    {
      id: mainHubId,
      ownerId: "user-duy",
      slug: "data-ai-certifications-2027",
      title: "Data & AI Certifications 2027",
      description:
        "Lộ trình chinh phục chứng chỉ Microsoft Fabric, Databricks, Claude & ClickHouse kèm lịch học tự động và đề thi DP-700 55 câu.",
      category: "data-ai",
      startDate: "2026-12-29",
      weekdayHours: 3,
      weekendHours: 5,
      restRanges: [
        { start: "2027-02-04", end: "2027-02-10", label: "Nghỉ Tết Nguyên đán" },
        { start: "2027-02-27", end: "2027-02-27", label: "Nghỉ hồi sức sau chuỗi 6 kỳ thi" },
      ],
      isPublic: true,
      clonedFromTemplateId: "tpl-data-ai-2027",
      createdAt: "2026-12-28T09:00:00.000Z",
      updatedAt: now,
    },
  ];

  const exams: Exam[] = [
    {
      id: "ex-dp700",
      hubId: mainHubId,
      code: "DP",
      name: "Microsoft DP-700",
      tag: "DP-700",
      color: "#4b8cf5",
      examDate: "2027-01-17",
      examTime: "Online linh hoạt",
      mode: "online",
      estHours: 31.5,
      result: null,
      links: [
        { label: "DP-700T00 Course", url: "https://learn.microsoft.com/en-us/training/courses/dp-700t00" },
        { label: "Practice Assessment", url: "https://learn.microsoft.com/en-us/credentials/certifications/fabric-data-engineer-associate/" },
      ],
      position: 0,
    },
    {
      id: "ex-de-pro",
      hubId: mainHubId,
      code: "DE",
      name: "Databricks Data Engineer Professional",
      tag: "DE PRO",
      color: "#e66b50",
      examDate: "2027-01-20",
      examTime: "09:00 sáng",
      locationName: "Tan Duc IT School JSC · 103 Pasteur, Q.1",
      mapUrl: "https://maps.app.goo.gl/baKCsAheUApT9Biq9",
      mode: "center",
      estHours: 24,
      result: null,
      links: [
        { label: "CertSafari DE Pro", url: "https://www.certsafari.com/databricks/data-engineer-professional-after-october-9" },
        { label: "Bản đồ Tan Duc IT School", url: "https://maps.app.goo.gl/baKCsAheUApT9Biq9" },
      ],
      position: 1,
    },
    {
      id: "ex-cf",
      hubId: mainHubId,
      code: "CF",
      name: "Claude Developer Foundations",
      tag: "CCDV-F",
      color: "#c58b6d",
      examDate: "2027-01-27",
      examTime: "16:00–18:15",
      locationName: "VIET Professional Co Ltd · 276–278 Ung Văn Khiêm, P.25",
      mapUrl: "https://maps.app.goo.gl/5hUeu7NorV7KfFBG8",
      mode: "center",
      estHours: 22,
      result: null,
      links: [
        { label: "Bản đồ VIET Professional", url: "https://maps.app.goo.gl/5hUeu7NorV7KfFBG8" },
      ],
      position: 2,
    },
    {
      id: "ex-cp",
      hubId: mainHubId,
      code: "CP",
      name: "Claude Developer Professional",
      tag: "CCDV-P",
      color: "#c58b6d",
      examDate: "2027-02-20",
      examTime: "17:00–19:15",
      locationName: "VIET Professional Co Ltd · 276–278 Ung Văn Khiêm, P.25",
      mapUrl: "https://maps.app.goo.gl/5hUeu7NorV7KfFBG8",
      mode: "center",
      estHours: 48,
      result: null,
      links: [
        { label: "Bản đồ VIET Professional", url: "https://maps.app.goo.gl/5hUeu7NorV7KfFBG8" },
      ],
      position: 3,
    },
    {
      id: "ex-af",
      hubId: mainHubId,
      code: "AF",
      name: "Claude Architect Foundations (CCAR-F)",
      tag: "CCAR-F",
      color: "#9b6950",
      examDate: "2027-02-26",
      examTime: "18:00–20:15",
      locationName: "VIET Professional Co Ltd · 276–278 Ung Văn Khiêm, P.25",
      mapUrl: "https://maps.app.goo.gl/5hUeu7NorV7KfFBG8",
      mode: "center",
      estHours: 17,
      result: null,
      links: [
        { label: "Bản đồ VIET Professional", url: "https://maps.app.goo.gl/5hUeu7NorV7KfFBG8" },
      ],
      position: 4,
    },
    {
      id: "ex-ch",
      hubId: mainHubId,
      code: "CH",
      name: "ClickHouse Certified Developer",
      tag: "CLICKHOUSE",
      color: "#d9a404",
      examDate: "2027-03-14",
      examTime: "Online · HackerRank 120 phút",
      mode: "online",
      estHours: 42,
      result: null,
      links: [
        { label: "Real-time Analytics Course", url: "https://learn.clickhouse.com/real-time-analytics-with-clickhouse" },
        { label: "Official Docs", url: "https://clickhouse.com/docs" },
      ],
      position: 5,
    },
  ];

  const domains: CurriculumDomain[] = [
    {
      id: "dom-dp-1",
      hubId: mainHubId,
      examId: "ex-dp700",
      title: "Implement & Manage Analytics Solutions",
      resourceUrl: "https://learn.microsoft.com/en-us/training/paths/implement-lakehouse-microsoft-fabric/",
      resourceLabel: "Microsoft Learn · Fabric Lakehouse",
      labDescription: "Thiết lập Workspace, Git integration (Azure Repos), Lakehouse shortcuts và RBAC/RLS/CLS.",
      lessons: [
        { id: "l1", label: "Fabric workspace roles & capacity licensing", done: false },
        { id: "l2", label: "Git integration & Deployment pipelines", done: false },
        { id: "l3", label: "OneLake shortcuts, caching & security (OLS/RLS/CLS/DDM)", done: false },
        { id: "l4", label: "Lifecycle management & item endorsement", done: false },
      ],
      note: "Chú ý: Power BI Dashboard không hỗ trợ endorsement; Git integration cần Fabric capacity.",
      position: 0,
    },
    {
      id: "dom-dp-2",
      hubId: mainHubId,
      examId: "ex-dp700",
      title: "Ingest & Transform Data",
      resourceUrl: "https://learn.microsoft.com/en-us/training/paths/ingest-data-with-microsoft-fabric/",
      resourceLabel: "Microsoft Learn · Data Ingestion",
      labDescription: "Dựng pipeline Medallion (Bronze → Silver → Gold), ForEach + Copy data retry, Eventstream & KQL.",
      lessons: [
        { id: "l1", label: "Copy data activity, Retry policy & Fault tolerance", done: false },
        { id: "l2", label: "PySpark & Spark SQL transformations (JOIN / MERGE)", done: false },
        { id: "l3", label: "Eventstream, Eventhouse & KQL datetime_diff", done: false },
      ],
      note: "",
      position: 1,
    },
    {
      id: "dom-dp-3",
      hubId: mainHubId,
      examId: "ex-dp700",
      title: "Monitor & Optimize Analytics Solutions",
      resourceUrl: "https://learn.microsoft.com/en-us/training/paths/work-with-data-warehouses-using-microsoft-fabric/",
      resourceLabel: "Microsoft Learn · Monitor & Optimize",
      labDescription: "Theo dõi DMV trên Warehouse, V-Order, OPTIMIZE/VACUUM Delta Lake, và KQL diagnostics.",
      lessons: [
        { id: "l1", label: "Monitor active queries with sys.dm_exec_sessions", done: false },
        { id: "l2", label: "Delta Lake OPTIMIZE, VACUUM & Liquid Clustering", done: false },
        { id: "l3", label: "Pipeline alerts & Monitoring Hub", done: false },
      ],
      note: "",
      position: 2,
    },
    {
      id: "dom-de-1",
      hubId: mainHubId,
      examId: "ex-de-pro",
      title: "Databricks Tooling, Unity Catalog & Delta Sharing",
      resourceUrl: "https://www.certsafari.com/databricks/data-engineer-professional-after-october-9",
      resourceLabel: "DE Pro Study Guide",
      labDescription: "Thiết lập Unity Catalog privileges, Asset Bundles (DABs), và Delta Sharing.",
      lessons: [
        { id: "l1", label: "Unity Catalog fine-grained access control", done: false },
        { id: "l2", label: "CI/CD with Databricks Asset Bundles (DABs)", done: false },
        { id: "l3", label: "Change Data Feed & Streaming Dedup", done: false },
      ],
      note: "",
      position: 0,
    },
    {
      id: "dom-ch-1",
      hubId: mainHubId,
      examId: "ex-ch",
      title: "Real-time Analytics with ClickHouse",
      resourceUrl: "https://learn.clickhouse.com/real-time-analytics-with-clickhouse",
      resourceLabel: "Official ClickHouse Course (10 modules)",
      labDescription: "Thực hành trực tiếp trên clickhouse-client: MergeTree, ORDER BY, Materialized Views, Dictionaries.",
      lessons: [
        { id: "l1", label: "Columnar storage & MergeTree engine family", done: false },
        { id: "l2", label: "Primary key, sparse index & data skipping", done: false },
        { id: "l3", label: "Incremental & Refreshable Materialized Views", done: false },
        { id: "l4", label: "ReplacingMergeTree, Deduplication & Sharding", done: false },
      ],
      note: "Thi thực hành 120 phút liên tục trên HackerRank, hạn link đến 30/12/2027.",
      position: 0,
    },
  ];

  const daysDraft = generateSchedule({
    hubId: mainHubId,
    startDate: "2026-12-29",
    weekdayHours: 3,
    weekendHours: 5,
    restRanges: hubs[0].restRanges,
    exams,
    domains,
  });

  const days: ScheduleDay[] = daysDraft.map((d) => ({
    ...d,
    hubId: mainHubId,
    tasks: d.tasks.map((t) => ({ ...t, dayId: d.id, hubId: mainHubId })),
  }));

  const parsedDp700 = parseQuizImport(dp700Raw, "DP-700 Practice Quiz (55 câu YouTube)");
  const quizzes: QuizBank[] = [
    {
      id: "quiz-dp700-rudix",
      ownerId: "user-duy",
      hubId: mainHubId,
      title: "DP-700 Practice Quiz (55 câu)",
      description:
        "Bộ 55 câu đã lọc trùng từ playlist YouTube Rudix, kèm Case Study 1 (Contoso), giải thích tiếng Việt và đối chiếu Microsoft Learn.",
      sourceUrl: parsedDp700.sourceUrl,
      passThreshold: 70,
      caseStudies: parsedDp700.caseStudies,
      questions: parsedDp700.questions,
      isPublic: true,
      createdAt: now,
    },
  ];

  const templates: StudyTemplate[] = [
    {
      id: "tpl-noi-khoa-30",
      slug: "noi-khoa-guideline-30-ngay",
      authorId: "user-duy",
      authorName: "Lê Đình Duy",
      title: "Cập nhật Nội khoa & Guideline lâm sàng · 30 ngày",
      description:
        "Lộ trình tự học 30 ngày dành cho bác sĩ và sinh viên y khoa (không cần kỳ thi): chia đều 4 chuyên đề Tim mạch, Nội tiết, Hô hấp & Kháng sinh kinh nghiệm theo lịch trực linh hoạt.",
      category: "medicine",
      difficulty: "Intermediate",
      totalHours: 45,
      examCount: 1,
      status: "published",
      isFeatured: true,
      isOfficial: true,
      cloneCount: 0,
      payload: {
        weekdayHours: 1.5,
        weekendHours: 2.5,
        exams: [
          {
            code: "GOAL",
            name: "Cập nhật Nội khoa & Guideline lâm sàng",
            tag: "NOI-KHOA",
            color: "#0F766E",
            offsetDays: 30,
            mode: "online",
            estHours: 45,
            domains: [
              {
                title: "Tim mạch: Tăng huyết áp & Suy tim",
                lessons: [
                  "Phân tầng nguy cơ tim mạch theo ESC/AHA",
                  "Lựa chọn thuốc hạ áp đầu tay & phối hợp liều",
                  "Cập nhật 4 trụ cột điều trị suy tim phân suất tống máu giảm",
                ],
              },
              {
                title: "Nội tiết: Đái tháo đường típ 2 & Biến chứng",
                lessons: [
                  "Mục tiêu HbA1c cá thể hóa theo ADA mới nhất",
                  "Chỉ định SGLT2i & GLP-1 RA bảo vệ tim – thận",
                  "Xử trí hạ đường huyết và kiểm soát đường huyết nội viện",
                ],
              },
              {
                title: "Hô hấp: Viêm phổi cộng đồng & COPD",
                lessons: [
                  "Đánh giá mức độ nặng CURB-65 và chỉ định nhập viện",
                  "Phân nhóm ABE và điều trị duy trì COPD",
                  "Xử trí đợt cấp COPD và theo dõi oxy máu",
                ],
              },
              {
                title: "Truyền nhiễm: Kháng sinh kinh nghiệm & Nhiễm khuẩn huyết",
                lessons: [
                  "Nhận diện sớm sepsis (NEWS2/SOFA) và gói 1 giờ",
                  "Nguyên tắc xuống thang kháng sinh theo kháng sinh đồ",
                  "Quản lý kháng sinh dự phòng và tránh lạm dụng",
                ],
              },
            ],
          },
        ],
      },
      createdAt: "2026-12-30T10:00:00.000Z",
      updatedAt: now,
    },
    {
      id: "tpl-data-ai-2027",
      slug: "data-ai-certifications-2027",
      authorId: "user-duy",
      authorName: "Lê Đình Duy",
      title: "Data & AI Certifications Sprint (Fabric · Databricks · Claude · ClickHouse)",
      description:
        "Lộ trình 76 ngày chinh phục 6 chứng chỉ thực chiến kèm sẵn bộ đề trắc nghiệm DP-700 (55 câu) và khung giáo án chi tiết.",
      category: "data-ai",
      difficulty: "Advanced",
      totalHours: 184.5,
      examCount: 6,
      status: "published",
      isFeatured: true,
      isOfficial: true,
      cloneCount: 0,
      payload: {
        weekdayHours: 3,
        weekendHours: 5,
        includeDp700Quiz: true,
        exams: [
          {
            code: "DP",
            name: "Microsoft DP-700",
            tag: "DP-700",
            color: "#4b8cf5",
            offsetDays: 19,
            mode: "online",
            estHours: 31.5,
            links: [
              { label: "DP-700T00 Course", url: "https://learn.microsoft.com/en-us/training/courses/dp-700t00" },
            ],
            domains: [
              {
                title: "Implement & Manage Analytics Solutions",
                lessons: ["Workspace roles & Git integration", "OneLake shortcuts & security", "Lifecycle & endorsement"],
              },
              {
                title: "Ingest & Transform Data",
                lessons: ["Copy data & Retry policy", "PySpark Medallion pipeline", "Eventhouse & KQL"],
              },
              {
                title: "Monitor & Optimize",
                lessons: ["Warehouse DMVs", "Delta Lake OPTIMIZE & VACUUM", "Monitoring Hub alerts"],
              },
            ],
          },
          {
            code: "DE",
            name: "Databricks Data Engineer Professional",
            tag: "DE PRO",
            color: "#e66b50",
            offsetDays: 22,
            mode: "center",
            estHours: 24,
          },
          {
            code: "CF",
            name: "Claude Developer Foundations",
            tag: "CCDV-F",
            color: "#c58b6d",
            offsetDays: 29,
            mode: "center",
            estHours: 22,
          },
          {
            code: "CH",
            name: "ClickHouse Certified Developer",
            tag: "CLICKHOUSE",
            color: "#d9a404",
            offsetDays: 75,
            mode: "online",
            estHours: 42,
          },
        ],
      },
      createdAt: "2026-12-28T10:00:00.000Z",
      updatedAt: now,
    },
    {
      id: "tpl-aws-saa",
      slug: "aws-saa-6-week-sprint",
      authorId: "user-duy",
      authorName: "Lê Đình Duy",
      title: "AWS Solutions Architect Associate · 6-Week Sprint",
      description:
        "Lộ trình 42 ngày tối ưu cho người đi làm (1.5h/ngày thường, 3h/cuối tuần), bám sát 4 domain chính của SAA-C03.",
      category: "cloud",
      difficulty: "Intermediate",
      totalHours: 48,
      examCount: 1,
      status: "published",
      isFeatured: true,
      isOfficial: true,
      cloneCount: 0,
      payload: {
        weekdayHours: 1.5,
        weekendHours: 3,
        exams: [
          {
            code: "SAA",
            name: "AWS Certified Solutions Architect – Associate",
            tag: "SAA-C03",
            color: "#d97706",
            offsetDays: 42,
            mode: "online",
            estHours: 48,
            links: [
              { label: "AWS Exam Guide", url: "https://aws.amazon.com/certification/certified-solutions-architect-associate/" },
            ],
            domains: [
              {
                title: "Design Secure Architectures (30%)",
                lessons: ["IAM roles, policies & SSO", "VPC Security Groups & NACLs", "KMS, Secrets Manager & WAF"],
              },
              {
                title: "Design Resilient Architectures (26%)",
                lessons: ["Multi-AZ & Read Replicas", "SQS, SNS & EventBridge decoupling", "Auto Scaling & Route 53 failover"],
              },
              {
                title: "High-Performing & Cost-Optimized (44%)",
                lessons: ["S3 storage classes & CloudFront", "Compute sizing (EC2/ECS/Lambda)", "Cost Explorer & Savings Plans"],
              },
            ],
          },
        ],
      },
      createdAt: "2026-12-22T09:00:00.000Z",
      updatedAt: now,
    },
    {
      id: "tpl-ielts-75",
      slug: "ielts-75-intensive-45-days",
      authorId: "user-duy",
      authorName: "Lê Đình Duy",
      title: "IELTS Academic 7.5 · Intensive 45 Days",
      description:
        "Kế hoạch luyện đủ 4 kỹ năng Listening, Reading, Writing, Speaking kèm mock test mỗi cuối tuần.",
      category: "language",
      difficulty: "Intermediate",
      totalHours: 60,
      examCount: 1,
      status: "published",
      isFeatured: false,
      isOfficial: true,
      cloneCount: 0,
      payload: {
        weekdayHours: 1.5,
        weekendHours: 3,
        exams: [
          {
            code: "IELTS",
            name: "IELTS Academic (Target 7.5)",
            tag: "IELTS",
            color: "#0F766E",
            offsetDays: 45,
            mode: "center",
            estHours: 60,
            domains: [
              {
                title: "Listening & Reading Accuracy",
                lessons: ["Skimming & scanning strategies", "True/False/Not Given drills", "Map & matching headings"],
              },
              {
                title: "Writing Task 1 & Task 2",
                lessons: ["Overview & data comparison", "Opinion & discussion essays", "Coherence & lexical upgrades"],
              },
              {
                title: "Speaking Part 1–3 Fluency",
                lessons: ["2-minute Part 2 storytelling", "Abstract Part 3 reasoning", "Pronunciation & intonation review"],
              },
            ],
          },
        ],
      },
      createdAt: "2026-12-24T14:00:00.000Z",
      updatedAt: now,
    },
    {
      id: "tpl-gcp-pde-pending",
      slug: "gcp-pde-community-roadmap",
      authorId: "user-linh",
      authorName: "Nguyễn Khánh Linh",
      title: "Google Cloud Professional Data Engineer · 30 Days",
      description:
        "Template cộng đồng do thành viên gửi lên — đang chờ Admin kiểm duyệt trước khi xuất bản ra thư viện công khai.",
      category: "data-ai",
      difficulty: "Intermediate",
      totalHours: 36,
      examCount: 1,
      status: "pending",
      isFeatured: false,
      isOfficial: false,
      cloneCount: 0,
      payload: {
        weekdayHours: 2,
        weekendHours: 4,
        exams: [
          {
            code: "PDE",
            name: "GCP Professional Data Engineer",
            tag: "GCP-PDE",
            color: "#2563eb",
            offsetDays: 30,
            mode: "online",
            estHours: 36,
            domains: [
              {
                title: "BigQuery, Dataflow & Pub/Sub",
                lessons: ["Partitioning & clustering", "Apache Beam streaming", "IAM & VPC Service Controls"],
              },
            ],
          },
        ],
      },
      createdAt: "2026-12-29T16:15:00.000Z",
      updatedAt: "2026-12-29T16:15:00.000Z",
    },
  ];

  const auditLogs: AuditLog[] = [
    {
      id: "log-init-1",
      actorId: "user-duy",
      actorEmail: "duy@studyhub.local",
      action: "template.published",
      targetType: "template",
      targetId: "tpl-data-ai-2027",
      metadata: { title: "Data & AI Certifications Sprint" },
      createdAt: "2026-12-28T10:05:00.000Z",
    },
    {
      id: "log-init-2",
      actorId: "user-duy",
      actorEmail: "duy@studyhub.local",
      action: "template.published",
      targetType: "template",
      targetId: "tpl-aws-saa",
      metadata: { title: "AWS Solutions Architect Associate · 6-Week Sprint" },
      createdAt: "2026-12-22T09:10:00.000Z",
    },
    {
      id: "log-init-3",
      actorId: "user-linh",
      actorEmail: "linh@studyhub.local",
      action: "template.submitted",
      targetType: "template",
      targetId: "tpl-gcp-pde-pending",
      metadata: { title: "Google Cloud Professional Data Engineer · 30 Days" },
      createdAt: "2026-12-29T16:15:00.000Z",
    },
  ];

  return {
    version: 1,
    profiles,
    hubs,
    exams,
    days,
    domains,
    quizzes,
    quizProgress: [],
    templates,
    auditLogs,
  };
}
