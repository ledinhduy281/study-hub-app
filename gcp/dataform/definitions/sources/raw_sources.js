const tables = [
  { name: "profiles", description: "Raw user profiles snapshot from Supabase public.profiles" },
  { name: "study_hubs", description: "Raw study hubs/plans snapshot from Supabase public.study_hubs" },
  { name: "exams", description: "Raw exams and self-study goals from Supabase public.exams" },
  { name: "schedule_days", description: "Raw daily schedule slots from Supabase public.schedule_days" },
  { name: "schedule_tasks", description: "Raw scheduled study tasks from Supabase public.schedule_tasks" },
  { name: "curriculum_domains", description: "Raw syllabus domains/chapters from Supabase public.curriculum_domains" },
  { name: "quiz_banks", description: "Raw quiz question banks from Supabase public.quiz_banks" },
  { name: "quiz_progress", description: "Raw user quiz progress from Supabase public.quiz_progress" },
  { name: "templates", description: "Raw study plan templates from Supabase public.templates" },
  { name: "audit_logs", description: "Raw admin audit logs from Supabase public.audit_logs" },
  { name: "app_events", description: "Raw telemetry events from Supabase public.app_events" },
  { name: "sre_http_metrics", description: "Raw HTTP SLI & synthetic probe samples from Supabase public.sre_http_metrics" },
];

for (const tbl of tables) {
  declare({
    database: "erudite-skill-273102",
    schema: "studyhub_raw",
    name: tbl.name,
    description: tbl.description,
  });
}
