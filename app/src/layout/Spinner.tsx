export function Spinner() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center" role="status" aria-label="Učitavanje">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-100 border-t-brand-700" />
    </div>
  )
}
