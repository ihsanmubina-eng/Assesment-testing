export default function AppLoading() {
  return (
    <div className="min-h-screen bg-light-surface">
      <div className="h-16 border-b border-light-outline bg-light-surface-card" />
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-32 rounded-md border border-light-outline bg-light-surface-card p-5"
            >
              <div className="h-3.5 w-28 rounded bg-light-surface-variant" />
              <div className="mt-4 h-7 w-20 rounded bg-light-surface-variant" />
              <div className="mt-3 h-3 w-44 rounded bg-light-surface" />
            </div>
          ))}
        </div>
        <div className="h-72 rounded-md border border-light-outline bg-light-surface-card p-6">
          <div className="h-4 w-48 rounded bg-light-surface-variant" />
          <div className="mt-5 flex flex-col gap-3">
            {[0, 1, 2, 3].map((r) => (
              <div
                key={r}
                className="h-10 w-full rounded bg-light-surface"
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
