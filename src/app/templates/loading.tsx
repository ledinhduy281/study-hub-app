export default function TemplatesLoading() {
  return (
    <div className="flex flex-col gap-6 animate-pulse">
      <div className="flex flex-col gap-2">
        <div className="h-8 w-52 rounded-xl bg-[var(--surface-2)]" />
        <div className="h-4 w-96 max-w-full rounded-lg bg-[var(--surface-2)]" />
      </div>

      <div className="surface-card p-4 flex flex-col sm:flex-row justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-7 w-20 rounded-full bg-[var(--surface-2)]" />
          ))}
        </div>
        <div className="h-9 w-full sm:w-64 rounded-xl bg-[var(--surface-2)]" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="surface-card p-5 flex flex-col gap-3">
            <div className="flex justify-between">
              <div className="h-5 w-24 rounded-full bg-[var(--surface-2)]" />
              <div className="h-4 w-14 rounded bg-[var(--surface-2)]" />
            </div>
            <div className="h-5 w-4/5 rounded-lg bg-[var(--surface-2)]" />
            <div className="h-12 w-full rounded-lg bg-[var(--surface-2)]" />
            <div className="flex gap-2 pt-2">
              <div className="h-9 flex-1 rounded-xl bg-[var(--surface-2)]" />
              <div className="h-9 flex-1 rounded-xl bg-[var(--surface-2)]" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
