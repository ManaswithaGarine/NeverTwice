import { cva, type VariantProps } from 'class-variance-authority'
import {
  AlertTriangle,
  CloudOff,
  Info,
  LoaderCircle,
  RefreshCw,
  ShieldAlert,
  type LucideIcon,
} from 'lucide-react'
import type { HTMLAttributes, ReactNode } from 'react'

import { cn, getErrorMessage } from '../../lib/utils'
import { Button } from './Button'

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-5 whitespace-nowrap',
  {
    variants: {
      variant: {
        default: 'border-line-strong bg-panel-raised text-subtle',
        accent: 'border-accent/30 bg-accent/10 text-accent-bright',
        info: 'border-cyan/30 bg-cyan/10 text-cyan',
        success: 'border-emerald/30 bg-emerald/10 text-emerald',
        warning: 'border-amber/30 bg-amber/10 text-amber',
        danger: 'border-rose/30 bg-rose/10 text-rose',
        muted: 'border-line bg-surface text-muted',
      },
    },
    defaultVariants: { variant: 'default' },
  },
)

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  dot?: boolean
}

export function Badge({ className, variant, dot, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props}>
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  )
}

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle className={cn('h-4 w-4 animate-spin text-accent-bright', className)} />
}

export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('shimmer rounded-lg', className)} {...props} />
}

export function Progress({
  value,
  className,
  indicatorClassName,
}: {
  value: number
  className?: string
  indicatorClassName?: string
}) {
  const clamped = Math.min(100, Math.max(0, value))
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      className={cn('h-1.5 w-full overflow-hidden rounded-full bg-line', className)}
    >
      <div
        className={cn('h-full rounded-full bg-accent transition-all duration-500', indicatorClassName)}
        style={{ width: `${clamped}%` }}
      />
    </div>
  )
}

type AlertTone = 'info' | 'success' | 'warning' | 'danger' | 'neutral'

const alertTones: Record<AlertTone, { className: string; icon: LucideIcon }> = {
  info: { className: 'border-cyan/25 bg-cyan/[0.06] text-cyan', icon: Info },
  success: { className: 'border-emerald/25 bg-emerald/[0.06] text-emerald', icon: ShieldAlert },
  warning: { className: 'border-amber/25 bg-amber/[0.06] text-amber', icon: AlertTriangle },
  danger: { className: 'border-rose/25 bg-rose/[0.06] text-rose', icon: ShieldAlert },
  neutral: { className: 'border-line-strong bg-panel-raised/60 text-subtle', icon: Info },
}

export function Alert({
  tone = 'neutral',
  title,
  children,
  className,
  icon,
}: {
  tone?: AlertTone
  title?: ReactNode
  children?: ReactNode
  className?: string
  icon?: ReactNode
}) {
  const config = alertTones[tone]
  const Icon = config.icon
  return (
    <div
      role={tone === 'danger' || tone === 'warning' ? 'alert' : undefined}
      className={cn('flex gap-3 rounded-xl border px-4 py-3 text-sm', config.className, className)}
    >
      <div className="mt-0.5 shrink-0">{icon ?? <Icon className="h-4 w-4" />}</div>
      <div className="min-w-0 flex-1">
        {title ? <p className="font-medium text-ink">{title}</p> : null}
        {children ? (
          <div className={cn('text-xs leading-relaxed text-subtle', title && 'mt-1')}>
            {children}
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <div className="rounded-2xl border border-line/80 bg-panel/70 p-5">
      <Skeleton className="h-4 w-1/3" />
      <div className="mt-4 space-y-2.5">
        {Array.from({ length: lines }).map((_, index) => (
          <Skeleton
            key={index}
            className={cn('h-3', index === lines - 1 ? 'w-2/3' : 'w-full')}
          />
        ))}
      </div>
    </div>
  )
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon
  title: string
  description: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-surface/40 px-6 py-12 text-center',
        className,
      )}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-line-strong bg-panel-raised text-muted">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="mt-4 text-sm font-semibold text-ink">{title}</h3>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  )
}

export function ErrorState({
  error,
  onRetry,
  title = 'Unable to load this view',
  compact = false,
}: {
  error: unknown
  onRetry?: () => void
  title?: string
  compact?: boolean
}) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-rose/25 bg-rose/[0.04] px-5 text-center',
        compact ? 'py-5' : 'py-9',
      )}
    >
      <CloudOff className="h-5 w-5 text-rose" />
      <p className="mt-3 text-sm font-medium text-ink">{title}</p>
      <p className="mt-1 max-w-lg text-xs leading-relaxed text-muted">{getErrorMessage(error)}</p>
      {onRetry ? (
        <Button
          variant="secondary"
          size="sm"
          className="mt-4"
          icon={<RefreshCw className="h-3.5 w-3.5" />}
          onClick={onRetry}
        >
          Retry
        </Button>
      ) : null}
    </div>
  )
}
