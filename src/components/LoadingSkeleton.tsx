type LoadingSkeletonProps = {
  label: string
  rows?: number
  className?: string
}

export default function LoadingSkeleton({
  label,
  rows = 2,
  className = '',
}: LoadingSkeletonProps) {
  return (
    <div
      role="status"
      aria-label={label}
      aria-busy="true"
      className={`grid gap-3 ${className}`}
    >
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} aria-hidden="true" className="bq-skeleton-card">
          <span className="bq-skeleton-line w-3/4" />
          <span className="bq-skeleton-line w-1/2" />
          <span className="bq-skeleton-line w-full" />
        </div>
      ))}
    </div>
  )
}
