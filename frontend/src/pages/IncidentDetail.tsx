import {
  ArrowLeft,
  BrainCircuit,
  Clock,
  Database,
  FileText,
  History,
  PlayCircle,
  RefreshCw,
  Settings2,
  Sparkles,
  Tag,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { AnalysisPanel } from '../components/analysis/AnalysisPanel'
import { RiskAssessmentCard } from '../components/analysis/RiskAssessmentCard'
import { PageHeader } from '../components/layout/PageHeader'
import { SeverityBadge, StatusBadge } from '../components/domain/Indicators'
import { FeedbackForm } from '../components/incidents/FeedbackForm'
import { RiskCheckPanel } from '../components/incidents/RiskCheckPanel'
import { Button, buttonVariants } from '../components/ui/Button'
import { Card, CardContent, CardHeader } from '../components/ui/Card'
import { Alert, Badge, EmptyState, ErrorState, Skeleton } from '../components/ui/Feedback'
import { Select, Switch } from '../components/ui/Overlays'
import { useToast } from '../components/ui/Toast'
import { useAnalyzeIncident, useIncident } from '../hooks/queries'
import type { MemoryBudget } from '../lib/types'
import { formatDate, formatRelative, getErrorMessage, titleCase } from '../lib/utils'

export default function IncidentDetail() {
  const { incidentId } = useParams<{ incidentId: string }>()
  const toast = useToast()
  const incidentQuery = useIncident(incidentId)
  const analyze = useAnalyzeIncident()
  const [includeReflection, setIncludeReflection] = useState(false)
  const [reflectBudget, setReflectBudget] = useState<MemoryBudget>('mid')
  const [feedbackAction, setFeedbackAction] = useState('')
  const [analysisError, setAnalysisError] = useState<{ incidentId: string; message: string } | null>(
    null,
  )

  const detail = incidentQuery.data
  const incident = detail?.incident
  const analyses = detail?.analyses ?? []
  const latestAnalysis = analyses[0]
  const feedbackRecords = detail?.feedback ?? []

  const suggestedActions = useMemo(() => {
    if (!latestAnalysis) return []
    const items = [
      ...latestAnalysis.risky_actions.map((action) => action.action),
      ...latestAnalysis.recommendations
        .filter((recommendation) => recommendation.historically_failed)
        .map((recommendation) => recommendation.action),
    ]
    return Array.from(new Set(items))
  }, [latestAnalysis])

  const topHypothesis = useMemo(() => {
    if (!latestAnalysis) return ''
    const sorted = [...latestAnalysis.root_cause_hypotheses].sort((a, b) => b.confidence - a.confidence)
    return sorted[0]?.hypothesis ?? ''
  }, [latestAnalysis])

  const runAnalysis = async () => {
    if (!incidentId) return
    setAnalysisError(null)
    try {
      await analyze.mutateAsync({
        incidentId,
        payload: { include_reflection: includeReflection, reflect_budget: reflectBudget },
      })
      toast.success('Analysis complete', 'Hindsight recall, risk checks, and guidance were refreshed.')
    } catch (error) {
      const message = getErrorMessage(error)
      setAnalysisError({ incidentId, message })
      toast.error('Analysis failed', message)
    }
  }

  const chooseFeedbackAction = (action: string) => {
    setFeedbackAction(action)
    window.requestAnimationFrame(() => {
      document.getElementById('feedback-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  if (incidentQuery.isPending) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Incident workspace" title="Loading incident…" />
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-5">
            <Skeleton className="h-52 w-full" />
            <Skeleton className="h-72 w-full" />
          </div>
          <div className="space-y-5">
            <Skeleton className="h-44 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        </div>
      </div>
    )
  }

  if (incidentQuery.isError || !incident) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Incident workspace"
          title="Incident unavailable"
          actions={
            <Link to="/incidents" className={buttonVariants({ variant: 'secondary', size: 'md' })}>
              <ArrowLeft className="h-4 w-4" />
              Back to workspace
            </Link>
          }
        />
        <ErrorState
          error={incidentQuery.error ?? new Error('The incident could not be found.')}
          onRetry={() => incidentQuery.refetch()}
          title="Could not load this incident"
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Incident workspace"
        title={incident.title}
        description={`${incident.service} · ${incident.environment} · captured ${formatDate(incident.created_at)}`}
        actions={
          <>
            <Link to="/incidents" className={buttonVariants({ variant: 'secondary', size: 'md' })}>
              <ArrowLeft className="h-4 w-4" />
              Workspace
            </Link>
            <Button
              variant="outline"
              size="md"
              icon={<RefreshCw className="h-4 w-4" />}
              onClick={() => incidentQuery.refetch()}
            >
              Refresh
            </Button>
            <Button
              variant="primary"
              size="md"
              loading={analyze.isPending}
              icon={<BrainCircuit className="h-4 w-4" />}
              onClick={runAnalysis}
            >
              {latestAnalysis ? 'Re-run analysis' : 'Run analysis'}
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <SeverityBadge severity={incident.severity} />
        <StatusBadge status={incident.status} />
        <Badge variant="muted">
          <span className="font-mono">{incident.id}</span>
        </Badge>
        {incident.tags.map((tag) => (
          <Badge key={tag} variant="muted">
            #{tag}
          </Badge>
        ))}
      </div>

      {analysisError?.incidentId === incident.id ? (
        <Alert tone="danger" title="Analysis failed">
          {analysisError.message}
        </Alert>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader
              title="Incident context"
              description="The structured evidence submitted for this incident. Secret-like values are redacted by the backend."
              icon={<FileText className="h-4 w-4" />}
              action={<Badge variant="muted">Updated {formatRelative(incident.updated_at)}</Badge>}
            />
            <CardContent className="space-y-5">
              <div>
                <p className="text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                  Error symptoms
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {incident.error_symptoms.map((symptom) => (
                    <Badge key={symptom} variant="muted" className="py-1 whitespace-normal">
                      {symptom}
                    </Badge>
                  ))}
                </div>
              </div>

              {incident.additional_context ? (
                <Alert tone="neutral" title="Operator context">
                  {incident.additional_context}
                </Alert>
              ) : null}

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                    <FileText className="h-3 w-3" />
                    Log excerpts
                  </p>
                  {incident.logs.length ? (
                    <pre className="max-h-52 overflow-auto rounded-xl border border-line/80 bg-canvas/70 p-3 font-mono text-[11px] leading-relaxed text-subtle">
                      {incident.logs.join('\n')}
                    </pre>
                  ) : (
                    <p className="rounded-xl border border-dashed border-line-strong px-3 py-4 text-xs text-muted">
                      No log excerpts provided.
                    </p>
                  )}
                </div>
                <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-1">
                  <div className="rounded-xl border border-line/80 bg-surface/40 px-3.5 py-2">
                    <p className="flex items-center gap-1.5 py-1 text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                      <Database className="h-3 w-3" />
                      Infrastructure
                    </p>
                    {Object.entries(incident.infrastructure_config).length ? (
                      Object.entries(incident.infrastructure_config).map(([key, value]) => (
                        <div key={key} className="flex items-start justify-between gap-3 border-t border-line/50 py-1.5 text-xs">
                          <span className="font-mono text-muted">{key}</span>
                          <span className="text-right text-subtle">{value || '—'}</span>
                        </div>
                      ))
                    ) : (
                      <p className="border-t border-line/50 py-2 text-xs text-muted">None provided.</p>
                    )}
                  </div>
                  <div className="rounded-xl border border-line/80 bg-surface/40 px-3.5 py-2">
                    <p className="flex items-center gap-1.5 py-1 text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                      <Tag className="h-3 w-3" />
                      Software versions
                    </p>
                    {Object.entries(incident.software_versions).length ? (
                      Object.entries(incident.software_versions).map(([key, value]) => (
                        <div key={key} className="flex items-start justify-between gap-3 border-t border-line/50 py-1.5 text-xs">
                          <span className="font-mono text-muted">{key}</span>
                          <span className="text-right text-subtle">{value || '—'}</span>
                        </div>
                      ))
                    ) : (
                      <p className="border-t border-line/50 py-2 text-xs text-muted">None provided.</p>
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {analyze.isError ? (
            <Alert tone="danger" title="The latest analysis attempt failed">
              {getErrorMessage(analyze.error)}
            </Alert>
          ) : null}

          {analyze.isPending ? (
            <Card>
              <CardContent className="space-y-4 py-8">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-accent/25 bg-accent/10 text-accent-bright">
                    <Sparkles className="h-4 w-4 animate-pulse-soft" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-ink">Memory-aware analysis in progress</p>
                    <p className="mt-0.5 text-xs text-muted">
                      Recalling Hindsight experiences, checking failure rules, and generating guidance…
                    </p>
                  </div>
                </div>
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-32 w-full" />
                <Skeleton className="h-24 w-full" />
              </CardContent>
            </Card>
          ) : latestAnalysis ? (
            <AnalysisPanel analysis={latestAnalysis} onChooseAction={chooseFeedbackAction} />
          ) : (
            <EmptyState
              icon={BrainCircuit}
              title="No analysis yet"
              description="Run a memory-aware analysis to recall related experiences, detect previously failed fixes, assess risk, and generate recommendations."
              action={
                <Button
                  variant="primary"
                  loading={analyze.isPending}
                  icon={<PlayCircle className="h-4 w-4" />}
                  onClick={runAnalysis}
                >
                  Run memory-aware analysis
                </Button>
              }
            />
          )}

          <section id="feedback-section" className="scroll-mt-24">
            <FeedbackForm
              key={incident.id}
              incidentId={incident.id}
              defaultAction={feedbackAction}
              defaultRootCause={topHypothesis}
            />
          </section>

          {feedbackRecords.length ? (
            <Card>
              <CardHeader
                title="Recorded feedback"
                description={`${feedbackRecords.length} verified feedback record${feedbackRecords.length === 1 ? '' : 's'} for this incident.`}
                icon={<History className="h-4 w-4" />}
              />
              <CardContent className="space-y-3">
                {feedbackRecords.map((record) => (
                  <div key={record.id} className="rounded-xl border border-line/80 bg-surface/40 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium text-ink">{record.attempted_action}</p>
                        <p className="mt-0.5 text-[11px] text-muted">
                          Verified by {record.verified_by} · {formatDate(record.created_at)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge status={record.status} />
                        <Badge variant={record.memory_synced ? 'success' : 'warning'} dot>
                          {record.memory_synced ? 'Synced to Hindsight' : 'Local only'}
                        </Badge>
                      </div>
                    </div>
                    <div className="mt-3 grid gap-3 text-xs md:grid-cols-2">
                      <div>
                        <p className="text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                          Actual outcome
                        </p>
                        <p className="mt-1 leading-relaxed text-subtle">{record.actual_outcome}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                          Lessons learned
                        </p>
                        <p className="mt-1 leading-relaxed text-subtle">{record.lessons_learned}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Analysis controls"
              description="Choose whether Hindsight should synthesize an inferred reflection."
              icon={<Settings2 className="h-4 w-4" />}
            />
            <CardContent className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-ink">Include reflection</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">
                    Adds an AI-inferred operational lesson. Clearly separated from verified facts.
                  </p>
                </div>
                <Switch
                  checked={includeReflection}
                  onCheckedChange={setIncludeReflection}
                  ariaLabel="Include reflection"
                  disabled={analyze.isPending}
                />
              </div>
              <div>
                <p className="mb-1.5 text-xs font-medium text-subtle">Reflection budget</p>
                <Select
                  ariaLabel="Reflection budget"
                  value={reflectBudget}
                  onValueChange={(value) => setReflectBudget(value as MemoryBudget)}
                  disabled={!includeReflection || analyze.isPending}
                  options={[
                    { value: 'low', label: 'Low · fastest' },
                    { value: 'mid', label: 'Mid · balanced' },
                    { value: 'high', label: 'High · most thorough' },
                  ]}
                />
              </div>
              <Button
                variant="primary"
                className="w-full"
                loading={analyze.isPending}
                icon={<BrainCircuit className="h-4 w-4" />}
                onClick={runAnalysis}
              >
                {latestAnalysis ? 'Re-run memory-aware analysis' : 'Run memory-aware analysis'}
              </Button>
              {latestAnalysis ? (
                <div className="flex items-center justify-between gap-3 border-t border-line/70 pt-3 text-[11px] text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3 w-3" />
                    Latest {formatRelative(latestAnalysis.created_at)}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Database className="h-3 w-3" />
                    {latestAnalysis.memory.retrieved_memories} memories recalled
                  </span>
                </div>
              ) : null}
            </CardContent>
          </Card>

          {latestAnalysis ? (
            <RiskAssessmentCard
              assessment={latestAnalysis.risk_assessment}
              description="Deterministic risk findings for this incident and its recalled history."
            />
          ) : null}

          {latestAnalysis ? (
            <Card>
              <CardHeader
                title="Analysis history"
                description={`${analyses.length} analysis${analyses.length === 1 ? '' : 's'} stored for this incident.`}
                icon={<History className="h-4 w-4" />}
              />
              <CardContent className="space-y-2">
                {analyses.slice(0, 5).map((analysis, index) => (
                  <div
                    key={analysis.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-line/70 bg-surface/40 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-ink">
                        {index === 0 ? 'Latest analysis' : `Analysis ${analyses.length - index}`}
                      </p>
                      <p className="mt-0.5 truncate text-[10px] text-muted">
                        {formatDate(analysis.created_at)} · {analysis.model}
                      </p>
                    </div>
                    <Badge
                      variant={
                        analysis.risk_assessment.level === 'CRITICAL'
                          ? 'danger'
                          : analysis.risk_assessment.level === 'HIGH'
                            ? 'warning'
                            : 'muted'
                      }
                    >
                      {titleCase(analysis.risk_assessment.level)}
                    </Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          <RiskCheckPanel key={incident.id} incidentId={incident.id} suggestedActions={suggestedActions} />
        </div>
      </div>
    </div>
  )
}
