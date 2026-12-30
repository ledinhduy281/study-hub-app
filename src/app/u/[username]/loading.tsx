export default function ProfileLoading() {
  return (
    <div className="flex flex-col gap-6 animate-pulse">
      <div className="surface-card p-6 flex items-center gap-4">
        <div className="h-14 w-14 rounded-2xl bg-[var(--surface-2)]" />
        <div className="flex flex-col gap-2">
          <div className="h-6 w-48 rounded-lg bg-[var(--surface-2)]" />
          <div className="h-4 w-28 rounded bg-[var(--surface-2)]" />
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[0, 1].map((i) => (
          <div key={i} className="surface-card p-5 flex flex-col gap-3">
            <div className="h-5 w-32 rounded-full bg-[var(--surface-2)]" />
            <div className="h-6 w-3/4 rounded-lg bg-[var(--surface-2)]" />
            <div className="h-10 w-full rounded-lg bg-[var(--surface-2)]" />
          </div>
        ))}
      </div>
    </div>
  );
}
