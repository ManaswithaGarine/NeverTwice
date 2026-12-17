import type { HTMLAttributes, ReactNode } from 'react'

import { cn } from '../../lib/utils'

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-line/90 bg-panel/80 shadow-panel backdrop-blur-[2px]',
        className,
      )}
      {...props}
    />
  )
}

export function CardHeader({
  className,
  title,
  description,
  icon,
  action,
  children,
}: HTMLAttributes<HTMLDivElement> & {
  title?: ReactNode
  description?: ReactNode
  icon?: ReactNode
  action?: ReactNode
}) {
  return (
    <div
      className={cn(
        'flex items-start justify-between gap-4 border-b border-line/70 px-5 py-4',
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        {icon ? (
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line-strong bg-panel-raised text-accent-bright">
            {icon}
          </div>
        ) : null}
        <div className="min-w-0">
          {title ? <h2 className="text-sm font-semibold text-ink">{title}</h2> : null}
          {description ? (
            <p className="mt-1 text-xs leading-relaxed text-muted">{description}</p>
          ) : null}
          {children}
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}

export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-5', className)} {...props} />
}

export function CardFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex items-center justify-between gap-3 border-t border-line/70 px-5 py-3.5', className)}
      {...props}
    />
  )
}
