export default function TemplateDetailLoading() {
  return (
    <div className="flex flex-col gap-6 animate-pulse">
      <div className="h-4 w-36 rounded bg-[var(--surface-2)]" />
      <div className="surface-card p-6 flex flex-col gap-4">
        <div className="h-5 w-32 rounded-full bg-[var(--surface-2)]" />
        <div className="h-8 w-2/3 rounded-xl bg-[var(--surface-2)]" />
        <div className="h-4 w-full max-w-2xl rounded bg-[var(--surface-2)]" />
        <div className="h-10 w-44 rounded-xl bg-[var(--surface-2)]" />
      </div>
      <div className="surface-card p-5 flex flex-col gap-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-12 w-full rounded-xl bg-[var(--surface-2)]" />
        ))}
      </div>
    </div>
  );
}
