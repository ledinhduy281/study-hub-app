export default function HubDetailLoading() {
  return (
    <div className="flex flex-col gap-6 animate-pulse">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="flex flex-col gap-2.5 flex-1">
          <div className="h-5 w-44 rounded-full bg-[var(--surface-2)]" />
          <div className="h-9 w-2/3 max-w-xl rounded-xl bg-[var(--surface-2)]" />
          <div className="h-4 w-1/2 max-w-md rounded bg-[var(--surface-2)]" />
        </div>
        <div className="flex gap-2">
          <div className="h-9 w-24 rounded-xl bg-[var(--surface-2)]" />
          <div className="h-9 w-24 rounded-xl bg-[var(--surface-2)]" />
          <div className="h-9 w-20 rounded-xl bg-[var(--surface-2)]" />
        </div>
      </div>

      <div className="h-10 w-full sm:w-[440px] rounded-full bg-[var(--surface-2)]" />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="surface-card p-4 flex flex-col gap-2">
            <div className="h-3 w-20 rounded bg-[var(--surface-2)]" />
            <div className="h-7 w-16 rounded-lg bg-[var(--surface-2)]" />
          </div>
        ))}
      </div>

      <div className="surface-card p-5 flex flex-col gap-3">
        <div className="h-5 w-48 rounded-lg bg-[var(--surface-2)]" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-12 w-full rounded-xl bg-[var(--surface-2)]" />
        ))}
      </div>
    </div>
  );
}
