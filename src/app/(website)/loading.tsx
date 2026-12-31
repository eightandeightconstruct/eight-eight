export default function WebsiteLoading() {
  return (
    <div className="animate-pulse">
      <div className="bg-brand-navy">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="h-6 w-48 rounded-full bg-white/10" />
          <div className="mt-6 h-12 max-w-2xl rounded-lg bg-white/10" />
          <div className="mt-3 h-12 max-w-xl rounded-lg bg-white/10" />
          <div className="mt-6 h-5 max-w-lg rounded bg-white/10" />
          <div className="mt-8 flex gap-3">
            <div className="h-12 w-48 rounded-lg bg-brand-gold/30" />
            <div className="h-12 w-40 rounded-lg bg-white/10" />
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="h-28 rounded-2xl bg-secondary" />
          <div className="h-28 rounded-2xl bg-secondary" />
          <div className="h-28 rounded-2xl bg-secondary" />
          <div className="h-28 rounded-2xl bg-secondary" />
        </div>
      </div>
    </div>
  );
}