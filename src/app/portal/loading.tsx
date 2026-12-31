export default function PortalLoading() {
  return (
    <div className="animate-pulse space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-56 rounded-md bg-slate-200" />
          <div className="h-4 w-72 max-w-full rounded bg-slate-200/70" />
        </div>
        <div className="h-10 w-36 rounded-lg bg-slate-200" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="h-28 rounded-xl border border-border bg-white p-5">
          <div className="h-3.5 w-24 rounded bg-slate-200" />
          <div className="mt-4 h-7 w-28 rounded bg-slate-200" />
        </div>
        <div className="h-28 rounded-xl border border-border bg-white p-5">
          <div className="h-3.5 w-24 rounded bg-slate-200" />
          <div className="mt-4 h-7 w-28 rounded bg-slate-200" />
        </div>
        <div className="h-28 rounded-xl border border-border bg-white p-5">
          <div className="h-3.5 w-24 rounded bg-slate-200" />
          <div className="mt-4 h-7 w-28 rounded bg-slate-200" />
        </div>
        <div className="h-28 rounded-xl border border-border bg-white p-5">
          <div className="h-3.5 w-24 rounded bg-slate-200" />
          <div className="mt-4 h-7 w-28 rounded bg-slate-200" />
        </div>
      </div>

      <div className="h-72 rounded-xl border border-border bg-white p-5">
        <div className="h-5 w-44 rounded bg-slate-200" />
        <div className="mt-5 space-y-3">
          <div className="h-10 w-full rounded bg-slate-100" />
          <div className="h-10 w-full rounded bg-slate-100" />
          <div className="h-10 w-full rounded bg-slate-100" />
          <div className="h-10 w-full rounded bg-slate-100" />
        </div>
      </div>
    </div>
  );
}