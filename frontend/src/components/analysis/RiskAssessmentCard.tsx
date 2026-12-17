import {
  AlertTriangle,
  Ban,
  CircleHelp,
  Database,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'

import type { RiskAssessment } from '../../lib/types'
import { cn, getRiskColor, titleCase } from '../../lib/utils'
import { Card, CardContent, CardHeader } from '../ui/Card'
import { Alert, Badge } from '../ui/Feedback'
import { EvidenceSourceBadge, RiskBadge } from '../domain/Indicators'

export function RiskAssessmentCard({
  assessment,
  title = 'Risk assessment',
  description = 'Deterministic checks over recalled outcomes and the current incident context.',
  className,
}: {
  assessment: RiskAssessment
  title?: string
  description?: string
  className?: string
}) {
  const color = getRiskColor(assessment.level)
  const hasContent =
    assessment.findings.length > 0 ||
    assessment.dangerous_actions.length > 0 ||
    assessment.missing_evidence.length > 0

  return (
    <Card className={cn('overflow-hidden', className)}>
      <CardHeader
        title={title}
        description={description}
        icon={<ShieldAlert className="h-4 w-4" />}
        action={<RiskBadge level={assessment.level} score={assessment.score} />}
      />
      <CardContent className="space-y-5">
        <div>
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
              Composite risk score
            </p>
            <span className="tabular text-sm font-semibold text-ink">{assessment.score}/100</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-line">
            <div
              className="h-full rounded-full transition-all duration-700"
              style={{ width: `${Math.min(100, Math.max(0, assessment.score))}%`, backgroundColor: color }}
            />
          </div>
        </div>

        {!hasContent ? (
          <Alert tone="success" title="No deterministic risk findings" icon={<ShieldCheck className="h-4 w-4" />}>
            No repeated failures, conflicts, context mismatches, side effects, or missing evidence were
            detected for this analysis.
          </Alert>
        ) : null}

        {assessment.findings.length ? (
          <div>
            <p className="mb-2 text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
              Findings · {assessment.findings.length}
            </p>
            <div className="space-y-2.5">
              {assessment.findings.map((finding) => (
                <div
                  key={`${finding.rule_id}-${finding.category}-${finding.description}`}
                  className="rounded-xl border border-line/80 bg-surface/45 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <RiskBadge level={finding.level} />
                      <span className="text-xs font-medium text-ink">
                        {titleCase(finding.category)}
                      </span>
                    </div>
                    <EvidenceSourceBadge source={finding.evidence_source} />
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-subtle">{finding.description}</p>
                  {finding.related_incident_ids.length ? (
                    <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                      <Database className="h-3 w-3" />
                      Related:
                      {finding.related_incident_ids.map((incidentId) => (
                        <span key={incidentId} className="font-mono text-accent-bright">
                          {incidentId}
                        </span>
                      ))}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {assessment.dangerous_actions.length ? (
          <div>
            <p className="mb-2 text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
              Dangerous or previously failed actions
            </p>
            <div className="space-y-2">
              {assessment.dangerous_actions.map((action, index) => (
                <div
                  key={`${action.action}-${index}`}
                  className="rounded-xl border border-rose/20 bg-rose/[0.035] p-3.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2">
                      <Ban className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose" />
                      <p className="text-sm font-medium text-ink">{action.action}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {action.is_proposed ? <Badge variant="danger">Proposed</Badge> : null}
                      <RiskBadge level={action.risk_level} />
                    </div>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-subtle">{action.reason}</p>
                  {action.related_incident_ids.length ? (
                    <p className="mt-1.5 text-[11px] text-muted">
                      Evidence from{' '}
                      <span className="font-mono text-accent-bright">
                        {action.related_incident_ids.join(', ')}
                      </span>
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {assessment.missing_evidence.length ? (
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
              <CircleHelp className="h-3 w-3" />
              Missing evidence
            </p>
            <ul className="space-y-1.5">
              {assessment.missing_evidence.map((item) => (
                <li key={item} className="flex items-start gap-2 text-xs leading-relaxed text-subtle">
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <Alert tone="neutral" className="py-2.5">
          {assessment.advisory_notice}
        </Alert>
      </CardContent>
    </Card>
  )
}
