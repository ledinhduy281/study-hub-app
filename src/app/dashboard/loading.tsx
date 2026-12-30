export default function DashboardLoading() {
  return (
    <div className="flex flex-col gap-6 animate-pulse">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <div className="h-8 w-56 rounded-xl bg-[var(--surface-2)]" />
          <div className="h-4 w-80 max-w-full rounded-lg bg-[var(--surface-2)]" />
        </div>
        <div className="flex gap-2">
          <div className="h-10 w-36 rounded-xl bg-[var(--surface-2)]" />
          <div className="h-10 w-36 rounded-xl bg-[var(--surface-2)]" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[0, 1].map((i) => (
          <div key={i} className="surface-card p-5 flex flex-col gap-4">
            <div className="flex justify-between">
              <div className="h-5 w-32 rounded-full bg-[var(--surface-2)]" />
              <div className="h-5 w-5 rounded bg-[var(--surface-2)]" />
            </div>
            <div className="h-6 w-3/4 rounded-lg bg-[var(--surface-2)]" />
            <div className="h-4 w-full rounded bg-[var(--surface-2)]" />
            <div className="h-2 w-full rounded-full bg-[var(--surface-2)]" />
            <div className="pt-3 border-t border-[var(--border)] flex justify-between items-center">
              <div className="h-4 w-32 rounded bg-[var(--surface-2)]" />
              <div className="h-8 w-28 rounded-xl bg-[var(--surface-2)]" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
