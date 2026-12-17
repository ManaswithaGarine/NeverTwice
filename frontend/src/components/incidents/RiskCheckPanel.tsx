import { PlayCircle, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { useRiskCheck } from '../../hooks/queries'
import { getErrorMessage, toLines } from '../../lib/utils'
import { RiskAssessmentCard } from '../analysis/RiskAssessmentCard'
import { Button } from '../ui/Button'
import { Card, CardContent, CardHeader } from '../ui/Card'
import { Alert, Badge } from '../ui/Feedback'
import { Field, Textarea } from '../ui/Form'

export function RiskCheckPanel({
  incidentId,
  suggestedActions = [],
}: {
  incidentId: string
  suggestedActions?: string[]
}) {
  const riskCheck = useRiskCheck()
  const [actionsOverride, setActionsOverride] = useState<string | null>(null)
  const [error, setError] = useState('')
  const actionsText = actionsOverride ?? suggestedActions.slice(0, 2).join('\n')
  const setActionsText = setActionsOverride

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const actions = toLines(actionsText)
    if (!actions.length) {
      setError('Add at least one proposed action to check.')
      return
    }
    setError('')
    try {
      await riskCheck.mutateAsync({ incidentId, proposedActions: actions })
    } catch (submitError) {
      setError(getErrorMessage(submitError))
    }
  }

  return (
    <Card>
      <CardHeader
        title="Context-specific risk check"
        description="Check proposed actions against deterministic failure rules and recalled outcomes."
        icon={<ShieldCheck className="h-4 w-4" />}
        action={
          riskCheck.data ? (
            <Badge variant="accent">Checked {new Date(riskCheck.data.checked_at).toLocaleTimeString()}</Badge>
          ) : undefined
        }
      />
      <CardContent className="space-y-4">
        <form onSubmit={handleSubmit} className="space-y-3">
          <Field
            label="Proposed actions"
            htmlFor="risk-actions"
            hint="One action per line. NeverTwice only assesses risk; it does not execute actions."
          >
            <Textarea
              id="risk-actions"
              value={actionsText}
              onChange={(event) => setActionsText(event.target.value)}
              rows={3}
              placeholder={'Restart Redis pods\nSet maxmemory-policy allkeys-lru'}
            />
          </Field>
          {suggestedActions.length ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-muted">Flagged suggestions:</span>
              {suggestedActions.slice(0, 3).map((action) => (
                <button
                  key={action}
                  type="button"
                  onClick={() => setActionsText(actionsText ? `${actionsText}\n${action}` : action)}
                  className="rounded-full border border-line-strong bg-surface/60 px-2.5 py-0.5 text-left text-[11px] text-subtle transition-colors hover:border-accent/40 hover:text-accent-bright"
                >
                  + {action}
                </button>
              ))}
            </div>
          ) : null}
          {error ? <Alert tone="danger">{error}</Alert> : null}
          <Button
            type="submit"
            variant="secondary"
            icon={<PlayCircle className="h-4 w-4" />}
            loading={riskCheck.isPending}
          >
            Run risk check
          </Button>
        </form>

        {riskCheck.isError ? (
          <Alert tone="danger" title="Risk check failed">
            {getErrorMessage(riskCheck.error)}
          </Alert>
        ) : null}

        {riskCheck.data ? (
          <div className="space-y-4">
            <RiskAssessmentCard
              assessment={riskCheck.data.risk_assessment}
              title="Proposed action risk"
              description="Deterministic assessment for the actions entered above."
              className="bg-surface/40"
            />
            {riskCheck.data.relevant_experiences.length ? (
              <div className="rounded-xl border border-line/80 bg-surface/40 px-3.5 py-3">
                <p className="text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                  Matched experiences · {riskCheck.data.relevant_experiences.length}
                </p>
                <p className="mt-1.5 font-mono text-[11px] leading-relaxed text-accent-bright">
                  {riskCheck.data.relevant_experiences
                    .map((item) => item.experience.incident_id)
                    .join(' · ')}
                </p>
              </div>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
