export default function AppLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-light-surface px-4">
      <div className="flex items-center gap-3 rounded-md border border-light-outline bg-light-surface-card px-5 py-3.5 text-[13px] font-medium text-light-on-surface-variant">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-light-outline-strong border-t-royal-blue" />
        <span>Memuat halaman...</span>
      </div>
    </div>
  );
}
