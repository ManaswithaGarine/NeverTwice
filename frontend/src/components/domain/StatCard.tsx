import type { LucideIcon } from 'lucide-react'

import { cn } from '../../lib/utils'
import { Card } from '../ui/Card'
import { Skeleton } from '../ui/Feedback'

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'accent',
  loading = false,
  className,
}: {
  label: string
  value: string | number
  hint?: string
  icon: LucideIcon
  tone?: 'accent' | 'cyan' | 'emerald' | 'amber' | 'rose'
  loading?: boolean
  className?: string
}) {
  const toneMap = {
    accent: 'border-accent/25 bg-accent/10 text-accent-bright',
    cyan: 'border-cyan/25 bg-cyan/10 text-cyan',
    emerald: 'border-emerald/25 bg-emerald/10 text-emerald',
    amber: 'border-amber/25 bg-amber/10 text-amber',
    rose: 'border-rose/25 bg-rose/10 text-rose',
  }

  return (
    <Card className={cn('relative overflow-hidden p-4', className)}>
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-line-strong to-transparent" />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium tracking-wide text-muted uppercase">{label}</p>
          {loading ? (
            <Skeleton className="mt-2.5 h-7 w-20" />
          ) : (
            <p className="tabular mt-1.5 text-2xl font-semibold tracking-tight text-ink">{value}</p>
          )}
          {hint ? (
            <p className="mt-1 truncate text-[11px] text-muted" title={hint}>
              {hint}
            </p>
          ) : null}
        </div>
        <div
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border',
            toneMap[tone],
          )}
        >
          <Icon className="h-4 w-4" />
        </div>
      </div>
    </Card>
  )
}
