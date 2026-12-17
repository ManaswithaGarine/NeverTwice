import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  CircleHelp,
  Database,
  FileSearch,
  Layers,
  MessageSquarePlus,
  Quote,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react'

import type {
  AnalysisResponse,
  EvidenceItem,
  Recommendation,
  RiskFinding,
  RootCauseHypothesis,
} from '../../lib/types'
import { cn, titleCase } from '../../lib/utils'
import { ExperienceCard } from '../domain/ExperienceCard'
import {
  ConfidenceBar,
  EvidenceSourceBadge,
  RiskBadge,
} from '../domain/Indicators'
import { Button } from '../ui/Button'
import { Card, CardContent, CardHeader } from '../ui/Card'
import { Alert, Badge, EmptyState } from '../ui/Feedback'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/Overlays'

function EvidenceList({ evidence }: { evidence: EvidenceItem[] }) {
  return (
    <div className="space-y-2">
      {evidence.map((item, index) => (
        <div
          key={`${item.source}-${item.incident_id ?? index}-${index}`}
          className="rounded-lg border border-line/70 bg-surface/40 px-3 py-2.5"
        >
          <div className="flex flex-wrap items-center gap-2">
            <EvidenceSourceBadge source={item.source} />
            {item.incident_id ? (
              <span className="font-mono text-[10px] text-accent-bright">{item.incident_id}</span>
            ) : null}
            {item.memory_fact_id ? (
              <span className="font-mono text-[10px] text-muted">{item.memory_fact_id}</span>
            ) : null}
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-subtle">{item.description}</p>
          {item.observation ? (
            <p className="mt-1 text-[11px] text-muted">Observation: {item.observation}</p>
          ) : null}
        </div>
      ))}
    </div>
  )
}

function RecommendationCard({
  recommendation,
  onChooseAction,
}: {
  recommendation: Recommendation
  onChooseAction?: (action: string) => void
}) {
  const historicalVariant =
    recommendation.historical_status === 'failed'
      ? 'danger'
      : recommendation.historical_status === 'successful'
        ? 'success'
        : recommendation.historical_status === 'mixed'
          ? 'warning'
          : 'muted'

  return (
    <Card
      className={cn(
        'overflow-hidden',
        recommendation.historically_failed
          ? 'border-rose/30 bg-rose/[0.025]'
          : recommendation.risk_level === 'CRITICAL' || recommendation.risk_level === 'HIGH'
            ? 'border-amber/25'
            : '',
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-4">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className={cn(
              'tabular flex h-7 w-9 shrink-0 items-center justify-center rounded-lg border text-[11px] font-semibold',
              recommendation.historically_failed
                ? 'border-rose/35 bg-rose/10 text-rose'
                : 'border-accent/25 bg-accent/10 text-accent-bright',
            )}
          >
            P{recommendation.priority}
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold leading-snug text-ink">{recommendation.action}</h3>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <RiskBadge level={recommendation.risk_level} />
              <Badge variant={historicalVariant}>
                Historical: {titleCase(recommendation.historical_status)}
              </Badge>
              {recommendation.historically_failed ? (
                <Badge variant="danger">
                  <Ban className="h-3 w-3" />
                  Previously failed
                </Badge>
              ) : null}
            </div>
          </div>
        </div>
        {onChooseAction ? (
          <Button
            variant="outline"
            size="sm"
            icon={<MessageSquarePlus className="h-3.5 w-3.5" />}
            onClick={() => onChooseAction(recommendation.action)}
          >
            Use in feedback
          </Button>
        ) : null}
      </div>

      <div className="space-y-4 border-t border-line/70 px-4 py-4">
        <p className="text-sm leading-relaxed text-subtle">{recommendation.rationale}</p>

        {recommendation.historically_failed ? (
          <Alert tone="danger" title="This action already failed in comparable history">
            Treat it as a known negative signal, not a candidate to repeat without new evidence.
          </Alert>
        ) : null}

        <div className="grid gap-3 md:grid-cols-2">
          {recommendation.prerequisites.length ? (
            <div className="rounded-xl border border-cyan/15 bg-cyan/[0.035] p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-cyan">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Prerequisites
              </p>
              <ul className="mt-2 space-y-1.5">
                {recommendation.prerequisites.map((item) => (
                  <li key={item} className="text-xs leading-relaxed text-subtle">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {recommendation.verification_steps.length ? (
            <div className="rounded-xl border border-emerald/15 bg-emerald/[0.035] p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-emerald">
                <FileSearch className="h-3.5 w-3.5" />
                Verify before and after
              </p>
              <ol className="mt-2 list-decimal space-y-1.5 pl-4">
                {recommendation.verification_steps.map((item) => (
                  <li key={item} className="text-xs leading-relaxed text-subtle">
                    {item}
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
        </div>

        {recommendation.cautions.length ? (
          <div className="rounded-xl border border-amber/15 bg-amber/[0.04] p-3">
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-amber">
              <AlertTriangle className="h-3.5 w-3.5" />
              Cautions
            </p>
            <ul className="mt-2 space-y-1.5">
              {recommendation.cautions.map((item) => (
                <li key={item} className="text-xs leading-relaxed text-subtle">
                  {item}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div>
          <p className="mb-2 text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
            Evidence · {recommendation.evidence.length}
          </p>
          <EvidenceList evidence={recommendation.evidence} />
        </div>
      </div>
    </Card>
  )
}

function HypothesisCard({
  hypothesis,
  index,
}: {
  hypothesis: RootCauseHypothesis
  index: number
}) {
  return (
    <details
      open={index === 0}
      className="group rounded-xl border border-line/80 bg-surface/40 transition-colors open:border-accent/25"
    >
      <summary className="flex cursor-pointer list-none items-start justify-between gap-3 px-4 py-3.5">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-accent/25 bg-accent/10 font-mono text-[10px] text-accent-bright">
            {index + 1}
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-medium leading-snug text-ink">{hypothesis.hypothesis}</h3>
            <ConfidenceBar confidence={hypothesis.confidence} className="mt-2" />
          </div>
        </div>
        <Quote className="mt-1 h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-4 border-t border-line/70 px-4 py-4">
        <p className="text-sm leading-relaxed text-subtle">{hypothesis.rationale}</p>
        <div>
          <p className="mb-2 text-[10px] font-semibold tracking-[0.14em] text-emerald uppercase">
            Supporting evidence
          </p>
          <EvidenceList evidence={hypothesis.supporting_evidence} />
        </div>
        {hypothesis.contradicting_evidence.length ? (
          <div>
            <p className="mb-2 text-[10px] font-semibold tracking-[0.14em] text-amber uppercase">
              Contradicting evidence
            </p>
            <EvidenceList evidence={hypothesis.contradicting_evidence} />
          </div>
        ) : null}
      </div>
    </details>
  )
}

function ContradictionList({ contradictions }: { contradictions: RiskFinding[] }) {
  if (!contradictions.length) return null
  return (
    <div className="space-y-2">
      {contradictions.map((finding, index) => (
        <div
          key={`${finding.rule_id}-${index}`}
          className="rounded-xl border border-amber/20 bg-amber/[0.035] p-3.5"
        >
          <div className="flex flex-wrap items-center gap-2">
            <RiskBadge level={finding.level} />
            <span className="text-xs font-medium text-ink">{titleCase(finding.category)}</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-subtle">{finding.description}</p>
          {finding.related_incident_ids.length ? (
            <p className="mt-1.5 font-mono text-[10px] text-muted">
              {finding.related_incident_ids.join(' · ')}
            </p>
          ) : null}
        </div>
      ))}
    </div>
  )
}

export function AnalysisPanel({
  analysis,
  onChooseAction,
}: {
  analysis: AnalysisResponse
  onChooseAction?: (action: string) => void
}) {
  const hypotheses = [...analysis.root_cause_hypotheses].sort((a, b) => b.confidence - a.confidence)
  const recommendations = [...analysis.recommendations].sort((a, b) => a.priority - b.priority)

  return (
    <div className="space-y-5">
      <Card className="overflow-hidden">
        <div className="border-b border-line/70 bg-gradient-to-r from-accent/[0.07] via-transparent to-cyan/[0.035] px-5 py-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="accent">
              <Sparkles className="h-3 w-3" />
              {analysis.model}
            </Badge>
            <Badge variant="muted">Analysis {analysis.id.slice(0, 12)}</Badge>
          </div>
          <p className="mt-3 text-[10px] font-semibold tracking-[0.16em] text-muted uppercase">
            Operator summary
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-ink">{analysis.summary}</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-3 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <Database className="h-3.5 w-3.5 text-accent-bright" />
            Bank <span className="font-mono text-subtle">{analysis.memory.bank_id}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5 text-cyan" />
            {analysis.memory.retrieved_memories} retrieved
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Quote className="h-3.5 w-3.5 text-emerald" />
            {analysis.memory.relevant_experiences} relevant experience
            {analysis.memory.relevant_experiences === 1 ? '' : 's'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-amber" />
            Reflection {analysis.memory.reflection_included ? 'included' : 'not requested'}
          </span>
        </div>
      </Card>

      {analysis.provenance_warnings.length ? (
        <Alert tone="warning" title="Provenance warnings">
          <ul className="space-y-1">
            {analysis.provenance_warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </Alert>
      ) : null}

      <Tabs defaultValue="guidance">
        <TabsList>
          <TabsTrigger value="guidance">
            <ShieldAlert className="h-3.5 w-3.5" />
            Guidance · {recommendations.length}
          </TabsTrigger>
          <TabsTrigger value="root-cause">
            <CircleHelp className="h-3.5 w-3.5" />
            Root cause · {hypotheses.length}
          </TabsTrigger>
          <TabsTrigger value="evidence">
            <Database className="h-3.5 w-3.5" />
            Evidence · {analysis.historical_experiences_used.length}
          </TabsTrigger>
          <TabsTrigger value="reflection">
            <Sparkles className="h-3.5 w-3.5" />
            Reflection
          </TabsTrigger>
        </TabsList>

        <TabsContent value="guidance" className="space-y-4">
          {analysis.contradictions.length || analysis.contradiction_notes.length ? (
            <Card>
              <CardHeader
                title="Contradictions in the memory record"
                description="Conflicting outcomes are surfaced rather than silently averaged."
                icon={<AlertTriangle className="h-4 w-4" />}
              />
              <CardContent className="space-y-3">
                <ContradictionList contradictions={analysis.contradictions} />
                {analysis.contradiction_notes.length ? (
                  <ul className="space-y-1.5">
                    {analysis.contradiction_notes.map((note) => (
                      <li key={note} className="flex items-start gap-2 text-xs leading-relaxed text-subtle">
                        <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber" />
                        {note}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </CardContent>
            </Card>
          ) : null}

          {recommendations.length ? (
            recommendations.map((recommendation) => (
              <RecommendationCard
                key={`${recommendation.action}-${recommendation.priority}`}
                recommendation={recommendation}
                onChooseAction={onChooseAction}
              />
            ))
          ) : (
            <EmptyState
              icon={ShieldAlert}
              title="No recommendations generated"
              description="The analysis did not return a remediation recommendation. Review missing evidence before acting."
            />
          )}

          {analysis.missing_evidence.length ? (
            <Card>
              <CardHeader
                title="Missing evidence"
                description="Information that would materially improve the next analysis."
                icon={<CircleHelp className="h-4 w-4" />}
              />
              <CardContent>
                <ul className="space-y-2">
                  {analysis.missing_evidence.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-xs leading-relaxed text-subtle">
                      <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber" />
                      {item}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}
        </TabsContent>

        <TabsContent value="root-cause" className="space-y-3">
          {hypotheses.length ? (
            hypotheses.map((hypothesis, index) => (
              <HypothesisCard key={`${hypothesis.hypothesis}-${index}`} hypothesis={hypothesis} index={index} />
            ))
          ) : (
            <EmptyState
              icon={CircleHelp}
              title="No root-cause hypotheses"
              description="The analysis did not return a ranked root-cause hypothesis."
            />
          )}
        </TabsContent>

        <TabsContent value="evidence" className="space-y-4">
          {analysis.historical_experiences_used.length ? (
            analysis.historical_experiences_used.map((retrieved, index) => (
              <ExperienceCard
                key={`${retrieved.experience.incident_id}-${index}`}
                retrieved={retrieved}
                compact
              />
            ))
          ) : (
            <EmptyState
              icon={Database}
              title="No relevant historical experiences"
              description="Hindsight recall returned no prior incidents for this context. The guidance relies on current observations and model inference only."
            />
          )}
        </TabsContent>

        <TabsContent value="reflection">
          {analysis.reflection ? (
            <div className="space-y-4">
              <Alert tone="info" title="AI-inferred reflection, not a verified fact">
                {analysis.reflection.disclaimer}
              </Alert>
              <Card>
                <CardHeader
                  title="Operational lesson inferred by Hindsight"
                  description={`Budget profile: ${String(analysis.reflection.structured_output ? 'structured' : 'narrative')} · ${analysis.reflection.memory_kind}`}
                  icon={<Sparkles className="h-4 w-4" />}
                />
                <CardContent className="space-y-4">
                  <p className="text-sm leading-relaxed text-subtle">{analysis.reflection.text}</p>
                  {analysis.reflection.based_on_memories.length ? (
                    <div>
                      <p className="mb-2 text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                        Based on {analysis.reflection.based_on_memories.length} recalled memories
                      </p>
                      <div className="space-y-2">
                        {analysis.reflection.based_on_memories.map((memory) => (
                          <div
                            key={memory.id}
                            className="rounded-lg border border-line/80 bg-surface/45 px-3 py-2.5"
                          >
                            <p className="text-xs leading-relaxed text-subtle">{memory.text}</p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] text-muted">
                              {memory.type ? <Badge variant="muted">{memory.type}</Badge> : null}
                              {memory.incident_id ? (
                                <span className="font-mono text-accent-bright">{memory.incident_id}</span>
                              ) : null}
                              {memory.document_id ? (
                                <span className="font-mono">{memory.document_id}</span>
                              ) : null}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between gap-3 text-[11px] text-muted">
                    <span>Bank {analysis.reflection.bank_id}</span>
                    <span>Reflected {new Date(analysis.reflection.reflected_at).toLocaleString()}</span>
                  </div>
                </CardContent>
              </Card>
            </div>
          ) : (
            <EmptyState
              icon={Sparkles}
              title="Reflection was not included"
              description="Enable reflection when running analysis to ask Hindsight to synthesize an AI-inferred operational lesson. Reflections are clearly marked as inferred, not verified fact."
            />
          )}
        </TabsContent>
      </Tabs>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-[11px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <XCircle className="h-3 w-3" />
          Advisory only
        </span>
        <span>Generated {new Date(analysis.created_at).toLocaleString()}</span>
        <span>{analysis.advisory_notice}</span>
      </div>
    </div>
  )
}
