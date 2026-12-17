import { motion } from 'framer-motion'
import {
  AlertTriangle,
  BrainCircuit,
  CheckCircle2,
  Circle,
  Database,
  LoaderCircle,
  Lock,
  MessageSquarePlus,
  PlayCircle,
  Radio,
  RefreshCw,
  Repeat2,
  RotateCcw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { PageHeader } from '../components/layout/PageHeader'
import { RiskBadge, StatusBadge } from '../components/domain/Indicators'
import { Button, buttonVariants } from '../components/ui/Button'
import { Card, CardContent, CardHeader } from '../components/ui/Card'
import { Alert, Badge, Progress } from '../components/ui/Feedback'
import { useToast } from '../components/ui/Toast'
import {
  useAnalyzeIncident,
  useCreateIncident,
  useHealth,
  useIncident,
  useMemoryHistory,
  useRecordFeedback,
  useRetryFeedbackMemorySync,
} from '../hooks/queries'
import {
  DEMO_FEEDBACK,
  DEMO_FOLLOW_UP_INCIDENT,
  DEMO_INCIDENT,
  GUIDED_DEMO_INCIDENT,
  DEMO_STEPS,
} from '../lib/demo'
import type { AnalysisResponse, FeedbackResponse } from '../lib/types'
import {
  cn,
  formatDate,
  getErrorMessage,
  providerStatusLabel,
  safeStorageGet,
  safeStorageSet,
  titleCase,
} from '../lib/utils'

const STORAGE_KEY = 'nevertwice.guided-demo.v1'

interface DemoProgress {
  incidentId: string
  followUpIncidentId: string
  reviewedFailed: boolean
  reviewedAlternatives: boolean
}

type StepState = 'locked' | 'ready' | 'running' | 'complete' | 'warning'

function loadProgress(): DemoProgress {
  const fallback: DemoProgress = {
    incidentId: '',
    followUpIncidentId: '',
    reviewedFailed: false,
    reviewedAlternatives: false,
  }
  const raw = safeStorageGet(STORAGE_KEY)
  if (!raw) return fallback
  try {
    const parsed = JSON.parse(raw) as Partial<DemoProgress>
    return {
      incidentId: typeof parsed.incidentId === 'string' ? parsed.incidentId : '',
      followUpIncidentId:
        typeof parsed.followUpIncidentId === 'string' ? parsed.followUpIncidentId : '',
      reviewedFailed: parsed.reviewedFailed === true,
      reviewedAlternatives: parsed.reviewedAlternatives === true,
    }
  } catch {
    return fallback
  }
}

function StepShell({
  index,
  state,
  children,
  action,
}: {
  index: number
  state: StepState
  children: ReactNode
  action?: ReactNode
}) {
  const step = DEMO_STEPS[index]
  const stateConfig = {
    locked: {
      icon: Lock,
      className: 'border-line/80 bg-panel/55',
      iconClass: 'border-line-strong bg-panel-raised text-muted',
      label: 'Locked',
    },
    ready: {
      icon: Circle,
      className: 'border-line-strong bg-panel/80',
      iconClass: 'border-accent/25 bg-accent/10 text-accent-bright',
      label: 'Ready',
    },
    running: {
      icon: LoaderCircle,
      className: 'border-accent/35 bg-accent/[0.035]',
      iconClass: 'border-accent/35 bg-accent/15 text-accent-bright',
      label: 'Running',
    },
    complete: {
      icon: CheckCircle2,
      className: 'border-emerald/25 bg-emerald/[0.025]',
      iconClass: 'border-emerald/30 bg-emerald/10 text-emerald',
      label: 'Complete',
    },
    warning: {
      icon: AlertTriangle,
      className: 'border-amber/30 bg-amber/[0.03]',
      iconClass: 'border-amber/30 bg-amber/10 text-amber',
      label: 'Attention',
    },
  }[state]
  const Icon = stateConfig.icon

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      id={`demo-step-${index}`}
      className={cn('scroll-mt-24 rounded-2xl border p-4 shadow-panel sm:p-5', stateConfig.className)}
    >
      <div className="flex items-start gap-3">
        <div
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border',
            stateConfig.iconClass,
          )}
        >
          <Icon className={cn('h-4.5 w-4.5', state === 'running' && 'animate-spin')} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.16em] text-muted uppercase">
                Step {index + 1} of {DEMO_STEPS.length} · {stateConfig.label}
              </p>
              <h2 className="mt-1 text-sm font-semibold text-ink sm:text-base">{step.title}</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted">{step.description}</p>
            </div>
            {action ? <div className="shrink-0">{action}</div> : null}
          </div>
          {children ? <div className="mt-4">{children}</div> : null}
        </div>
      </div>
    </motion.div>
  )
}

export default function GuidedDemo() {
  const toast = useToast()
  const health = useHealth()
  const createIncident = useCreateIncident()
  const analyzeIncident = useAnalyzeIncident()
  const recordFeedback = useRecordFeedback()
  const retryFeedbackSync = useRetryFeedbackMemorySync()
  const [progress, setProgress] = useState<DemoProgress>(loadProgress)
  const [localAnalysis, setLocalAnalysis] = useState<AnalysisResponse | null>(null)
  const [localFollowAnalysis, setLocalFollowAnalysis] = useState<AnalysisResponse | null>(null)
  const [localFeedback, setLocalFeedback] = useState<FeedbackResponse | null>(null)
  const [actionError, setActionError] = useState('')
  const [autoRunning, setAutoRunning] = useState(false)

  const incidentQuery = useIncident(progress.incidentId || undefined)
  const followUpQuery = useIncident(progress.followUpIncidentId || undefined)
  const memoryHistory = useMemoryHistory(100)

  useEffect(() => {
    safeStorageSet(STORAGE_KEY, JSON.stringify(progress))
  }, [progress])

  const incident = incidentQuery.data?.incident
  const analysis = localAnalysis ?? incidentQuery.data?.analyses[0]
  const followUpIncident = followUpQuery.data?.incident
  const followUpAnalysis = localFollowAnalysis ?? followUpQuery.data?.analyses[0]

  const serverFeedback = incidentQuery.data?.feedback ?? []
  const feedbackRecords =
    localFeedback && !serverFeedback.some((item) => item.id === localFeedback.feedback.id)
      ? [localFeedback.feedback, ...serverFeedback]
      : serverFeedback
  const feedbackRecorded = feedbackRecords.length > 0
  const latestFeedback = feedbackRecords[0]

  const retainOperation = memoryHistory.data?.items.find(
    (item) => item.incident_id === progress.incidentId && item.operation === 'retain',
  )
  const memorySynced =
    localFeedback?.memory_sync.status === 'synced' || latestFeedback?.memory_synced === true
  const syncDocumentId =
    localFeedback?.memory_sync.document_id ?? latestFeedback?.memory_document_id ?? null
  const syncOperationId =
    localFeedback?.memory_sync.memory_operation_id ??
    retainOperation?.external_id ??
    retainOperation?.id ??
    null
  const syncError = localFeedback?.memory_sync.error ?? retainOperation?.error ?? null

  const failedRecommendations =
    analysis?.recommendations.filter(
      (recommendation) =>
        recommendation.historically_failed || recommendation.historical_status === 'failed',
    ) ?? []
  const failedRiskyActions = analysis?.risky_actions ?? []
  const failureFindings =
    analysis?.risk_assessment.findings.filter(
      (finding) =>
        finding.category === 'repeated_failed_remediation' ||
        finding.category === 'conflicting_outcomes',
    ) ?? []
  const flaggedInInitial =
    failedRecommendations.length > 0 ||
    failedRiskyActions.length > 0 ||
    failureFindings.length > 0
  const flaggedInFollowUp =
    (followUpAnalysis?.recommendations.some((recommendation) => recommendation.historically_failed) ??
      false) ||
    (followUpAnalysis?.risky_actions.length ?? 0) > 0

  const includesRetainedFeedback = (candidate: AnalysisResponse | null | undefined) =>
    candidate?.historical_experiences_used.some(
      (retrieved) =>
        retrieved.experience.incident_id === progress.incidentId &&
        retrieved.experience.source === 'guided_demo',
    ) ?? false
  const retainedSeen = includesRetainedFeedback(followUpAnalysis)

  const demoOperations =
    memoryHistory.data?.items.filter(
      (operation) =>
        operation.incident_id === progress.incidentId ||
        operation.incident_id === progress.followUpIncidentId,
    ) ?? []

  const stepStates: StepState[] = [
    progress.incidentId
      ? 'complete'
      : createIncident.isPending || autoRunning
        ? 'running'
        : 'ready',
    analysis
      ? 'complete'
      : !progress.incidentId
        ? 'locked'
        : analyzeIncident.isPending || autoRunning
          ? 'running'
          : 'ready',
    progress.reviewedFailed
      ? 'complete'
      : !analysis
        ? 'locked'
        : 'ready',
    progress.reviewedAlternatives
      ? 'complete'
      : !progress.reviewedFailed
        ? 'locked'
        : 'ready',
    feedbackRecorded
      ? 'complete'
      : !progress.reviewedAlternatives
        ? 'locked'
        : recordFeedback.isPending || autoRunning
          ? 'running'
          : 'ready',
    !feedbackRecorded
      ? 'locked'
      : memorySynced
        ? 'complete'
        : 'warning',
    followUpAnalysis && memorySynced
      ? 'complete'
      : !feedbackRecorded || !memorySynced
        ? 'locked'
        : createIncident.isPending || analyzeIncident.isPending || autoRunning
          ? 'running'
          : 'ready',
    retainedSeen ? 'complete' : followUpAnalysis ? 'warning' : 'locked',
  ]

  const completedSteps = stepStates.filter((state) => state === 'complete').length
  const workflowComplete = Boolean(followUpAnalysis && memorySynced && retainedSeen)

  const busy =
    autoRunning ||
    createIncident.isPending ||
    analyzeIncident.isPending ||
    recordFeedback.isPending ||
    retryFeedbackSync.isPending

  const handleActionError = (error: unknown, title: string) => {
    const message = getErrorMessage(error)
    setActionError(message)
    toast.error(title, message)
  }

  const createInitialIncident = async (): Promise<string | null> => {
    setActionError('')
    try {
      const incident = await createIncident.mutateAsync(GUIDED_DEMO_INCIDENT)
      setProgress((current) => ({ ...current, incidentId: incident.id }))
      setLocalAnalysis(null)
      setLocalFeedback(null)
      toast.success('Demo incident created', `${incident.id} is ready for memory-aware analysis.`)
      return incident.id
    } catch (error) {
      handleActionError(error, 'Could not create demo incident')
      return null
    }
  }

  const analyzeFor = async (incidentId: string, includeReflection: boolean) => {
    const result = await analyzeIncident.mutateAsync({
      incidentId,
      payload: { include_reflection: includeReflection, reflect_budget: 'mid' },
    })
    if (incidentId === progress.incidentId) {
      setLocalAnalysis(result)
    } else {
      setLocalFollowAnalysis(result)
    }
    return result
  }

  const runInitialAnalysis = async () => {
    if (!progress.incidentId) return
    setActionError('')
    try {
      await analyzeFor(progress.incidentId, true)
      toast.success('Memory-aware analysis complete', 'Review the flagged failed fix and alternatives.')
    } catch (error) {
      handleActionError(error, 'Analysis failed')
    }
  }

  const runFollowUp = async () => {
    if (!feedbackRecorded || !memorySynced) return
    setActionError('')
    try {
      let followUpId = progress.followUpIncidentId
      if (!followUpId) {
        const followUp = await createIncident.mutateAsync(DEMO_FOLLOW_UP_INCIDENT)
        followUpId = followUp.id
        setProgress((current) => ({ ...current, followUpIncidentId: followUp.id }))
      }
      const result = await analyzeIncident.mutateAsync({
        incidentId: followUpId,
        payload: { include_reflection: false, reflect_budget: 'mid' },
      })
      setLocalFollowAnalysis(result)
      if (includesRetainedFeedback(result)) {
        toast.success(
          'Follow-up incident analyzed',
          'The retained demo feedback was retrieved in this subsequent incident.',
        )
      } else {
        toast.info(
          'Follow-up analyzed; new memory not recalled',
          'The analysis did not retrieve the new feedback. Re-run it to check again.',
        )
      }
    } catch (error) {
      handleActionError(error, 'Follow-up analysis failed')
    }
  }

  const rerunFollowUp = async () => {
    const followUpId = progress.followUpIncidentId
    if (!followUpId || !memorySynced) return
    setActionError('')
    try {
      const result = await analyzeIncident.mutateAsync({
        incidentId: followUpId,
        payload: { include_reflection: false, reflect_budget: 'mid' },
      })
      setLocalFollowAnalysis(result)
      if (includesRetainedFeedback(result)) {
        toast.success('Follow-up re-analyzed', 'The retained demo feedback was retrieved.')
      } else {
        toast.info(
          'New memory not recalled yet',
          'The analysis did not retrieve the retained feedback on this run.',
        )
      }
    } catch (error) {
      handleActionError(error, 'Follow-up re-analysis failed')
    }
  }

  const submitDemoFeedback = async () => {
    if (!progress.incidentId) return
    setActionError('')
    try {
      const response = await recordFeedback.mutateAsync({
        incidentId: progress.incidentId,
        payload: DEMO_FEEDBACK,
      })
      setLocalFeedback(response)
      if (response.memory_sync.status === 'synced') {
        toast.success('Synthetic demo feedback retained', 'Hindsight accepted the labeled demo experience.')
      } else {
        toast.info(
          'Feedback saved locally',
          response.memory_sync.error || 'Hindsight sync failed; local feedback is preserved.',
        )
      }
      await memoryHistory.refetch()
    } catch (error) {
      handleActionError(error, 'Could not record feedback')
    }
  }

  const retryDemoFeedbackSync = async () => {
    const feedbackId = localFeedback?.feedback.id ?? latestFeedback?.id
    if (!progress.incidentId || !feedbackId) return
    setActionError('')
    try {
      const response = await retryFeedbackSync.mutateAsync({
        incidentId: progress.incidentId,
        feedbackId,
      })
      setLocalFeedback(response)
      await Promise.all([memoryHistory.refetch(), incidentQuery.refetch()])
      if (response.memory_sync.status === 'synced') {
        toast.success('Synthetic feedback retained', 'The existing demo record was synced idempotently.')
        if (progress.followUpIncidentId) {
          try {
            const analysis = await analyzeIncident.mutateAsync({
              incidentId: progress.followUpIncidentId,
              payload: { include_reflection: false, reflect_budget: 'mid' },
            })
            setLocalFollowAnalysis(analysis)
          } catch (error) {
            handleActionError(error, 'Follow-up refresh failed')
          }
        }
      } else {
        toast.info(
          'Feedback remains local',
          response.memory_sync.error || 'Hindsight did not confirm the retry.',
        )
      }
    } catch (error) {
      handleActionError(error, 'Could not retry feedback sync')
    }
  }

  const autoRun = async () => {
    setAutoRunning(true)
    setActionError('')
    try {
      let incidentId = progress.incidentId
      let firstAnalysis = analysis
      if (!incidentId) {
        const incident = await createIncident.mutateAsync(GUIDED_DEMO_INCIDENT)
        incidentId = incident.id
        setProgress((current) => ({ ...current, incidentId: incident.id }))
      }
      if (!firstAnalysis) {
        firstAnalysis = await analyzeIncident.mutateAsync({
          incidentId,
          payload: { include_reflection: true, reflect_budget: 'mid' },
        })
        setLocalAnalysis(firstAnalysis)
      }
      setProgress((current) => ({
        ...current,
        reviewedFailed: true,
        reviewedAlternatives: true,
      }))
      let feedbackIsSynced = memorySynced
      if (!feedbackRecorded) {
        const response = await recordFeedback.mutateAsync({
          incidentId,
          payload: DEMO_FEEDBACK,
        })
        setLocalFeedback(response)
        feedbackIsSynced = response.memory_sync.status === 'synced'
      }
      if (!feedbackIsSynced) {
        throw new Error('Feedback is saved locally. Retry its Hindsight sync before running the follow-up.')
      }
      let followUpId = progress.followUpIncidentId
      if (!followUpId) {
        const followUp = await createIncident.mutateAsync(DEMO_FOLLOW_UP_INCIDENT)
        followUpId = followUp.id
        setProgress((current) => ({ ...current, followUpIncidentId: followUp.id }))
      }
      let followUpIncludesFeedback = retainedSeen
      if (!followUpAnalysis || !followUpIncludesFeedback) {
        const result = await analyzeIncident.mutateAsync({
          incidentId: followUpId,
          payload: { include_reflection: false, reflect_budget: 'mid' },
        })
        setLocalFollowAnalysis(result)
        followUpIncludesFeedback = includesRetainedFeedback(result)
      }
      await memoryHistory.refetch()
      if (followUpIncludesFeedback) {
        toast.success('Guided demo complete', 'The follow-up analysis retrieved the retained feedback.')
      } else {
        toast.info(
          'Follow-up did not retrieve the new memory',
          'No learning effect is claimed. Re-run the follow-up analysis to check for indexing updates.',
        )
      }
    } catch (error) {
      handleActionError(error, 'Guided demo stopped')
    } finally {
      setAutoRunning(false)
    }
  }

  const resetDemo = () => {
    setProgress((current) => ({
      ...current,
      reviewedFailed: false,
      reviewedAlternatives: false,
    }))
    setActionError('')
    toast.info(
      'Review checkpoints reset',
      'The existing demo incidents and feedback will be reused to avoid duplicate records.',
    )
  }

  const initialRecalled = analysis?.memory.retrieved_memories ?? 0
  const followRecalled = followUpAnalysis?.memory.retrieved_memories ?? 0
  const initialRelevant = analysis?.memory.relevant_experiences ?? 0
  const followRelevant = followUpAnalysis?.memory.relevant_experiences ?? 0

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Guided demonstration"
        title="The NeverTwice memory loop"
        description="Run a Redis OOM scenario end to end using the real backend: recall prior experiences, catch a previously failed restart, retain clearly labeled synthetic demo feedback, and replay a similar incident."
        actions={
          <>
            <Button
              variant="secondary"
              size="md"
              icon={<RotateCcw className="h-4 w-4" />}
              onClick={resetDemo}
              disabled={busy}
            >
              Reset review checkpoints
            </Button>
            <Button
              variant="primary"
              size="md"
              loading={autoRunning}
              disabled={(busy && !autoRunning) || workflowComplete}
              icon={<Sparkles className="h-4 w-4" />}
              onClick={() => void autoRun()}
            >
              {workflowComplete
                ? 'Workflow complete'
                : completedSteps > 0
                  ? 'Auto-complete remaining'
                  : 'Run full demo'}
            </Button>
          </>
        }
      />

      {health.isError ? (
        <Alert tone="danger" title="Backend unreachable">
          {getErrorMessage(health.error)} The guided workflow requires the FastAPI backend and its
          configured Hindsight and Groq services.
        </Alert>
      ) : null}

      {actionError ? (
        <Alert tone="danger" title="The last demo action failed">
          {actionError}
        </Alert>
      ) : null}

      <Card className="overflow-hidden border-accent/25 bg-gradient-to-br from-accent/[0.1] via-panel to-panel">
        <CardContent className="p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="accent">
                  <Radio className="h-3 w-3" />
                  Synthetic scenario
                </Badge>
                <Badge variant="muted">Redis 7.2.1 · clustered · production</Badge>
                {autoRunning ? <Badge variant="info">Auto-running…</Badge> : null}
              </div>
              <h2 className="mt-3 text-lg font-semibold tracking-tight text-ink">
                Redis OOM after a session traffic spike
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">
                The on-call engineer is considering restarting Redis pods. The memory bank contains
                earlier experiences where that exact action failed and where eviction policies behaved
                differently by context.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3 text-[11px] text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <Database className="h-3.5 w-3.5 text-accent-bright" />
                  Bank {health.data?.hindsight_bank_id ?? '—'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MessageSquarePlus className="h-3.5 w-3.5 text-cyan" />
                  Synthetic demo feedback is retained without engineer verification
                </span>
              </div>
            </div>
            <div className="w-full max-w-xs shrink-0 rounded-xl border border-line/80 bg-surface/45 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-semibold tracking-[0.16em] text-muted uppercase">
                  Walkthrough progress
                </p>
                <span className="tabular text-sm font-semibold text-ink">
                  {completedSteps}/{DEMO_STEPS.length}
                </span>
              </div>
              <Progress value={(completedSteps / DEMO_STEPS.length) * 100} className="mt-3" />
              <p className="mt-3 text-[11px] leading-relaxed text-muted">
                Actions call the live API.{' '}
                {health.data
                  ? `Hindsight ${providerStatusLabel(health.data.hindsight_status)} · Groq ${providerStatusLabel(health.data.groq_status)}.`
                  : 'Checking backend configuration.'}
              </p>
              {progress.incidentId ? (
                <Link
                  to={`/incidents/${progress.incidentId}`}
                  className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-accent-bright hover:text-ink"
                >
                  Open demo incident <Repeat2 className="h-3.5 w-3.5" />
                </Link>
              ) : null}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader
          title="Learning timeline"
          description="Eight live workflow stages. Select a stage to jump to its current evidence."
          icon={<Repeat2 className="h-4 w-4" />}
          action={
            <Badge variant="muted">
              {completedSteps}/{DEMO_STEPS.length} complete
            </Badge>
          }
        />
        <CardContent className="p-3 sm:p-4">
          <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
            {DEMO_STEPS.map((step, index) => {
              const state = stepStates[index]
              return (
                <li key={step.title}>
                  <button
                    type="button"
                    aria-label={`Go to step ${index + 1}: ${step.title} (${state})`}
                    aria-current={state === 'running' ? 'step' : undefined}
                    onClick={() =>
                      document.getElementById(`demo-step-${index}`)?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start',
                      })
                    }
                    className={cn(
                      'flex min-h-[72px] w-full items-start gap-2 rounded-xl border p-2.5 text-left transition-colors hover:border-accent/40 focus-visible:outline-offset-2',
                      state === 'complete'
                        ? 'border-emerald/30 bg-emerald/[0.035]'
                        : state === 'warning'
                          ? 'border-amber/30 bg-amber/[0.035]'
                          : state === 'running'
                            ? 'border-accent/40 bg-accent/[0.06]'
                            : 'border-line/80 bg-surface/40',
                    )}
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line-strong font-mono text-[10px] text-subtle">
                      {index + 1}
                    </span>
                    <span className="min-w-0">
                      <span className="block line-clamp-2 text-[11px] font-medium leading-snug text-ink">
                        {step.title}
                      </span>
                      <span className="mt-1 block text-[9px] text-muted">{titleCase(state)}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
        </CardContent>
      </Card>

      <Card>
        <CardHeader
          title="Observed Hindsight operations"
          description="Backend operation records for the two demo incidents; IDs and status are returned by the API."
          icon={<Database className="h-4 w-4" />}
          action={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Refresh Hindsight operation records"
              onClick={() => memoryHistory.refetch()}
            >
              <RefreshCw className={cn('h-3.5 w-3.5', memoryHistory.isFetching && 'animate-spin')} />
            </Button>
          }
        />
        <CardContent className="p-4">
          {memoryHistory.isPending ? (
            <div className="grid gap-2 md:grid-cols-3">
              <div className="h-16 animate-pulse rounded-lg bg-panel-raised" />
              <div className="h-16 animate-pulse rounded-lg bg-panel-raised" />
              <div className="h-16 animate-pulse rounded-lg bg-panel-raised" />
            </div>
          ) : memoryHistory.isError ? (
            <Alert tone="danger" title="Operation history unavailable">
              {getErrorMessage(memoryHistory.error)}
            </Alert>
          ) : demoOperations.length ? (
            <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
              {demoOperations.slice(0, 9).map((operation) => (
                <div
                  key={operation.id}
                  className="min-w-0 rounded-lg border border-line/80 bg-surface/40 px-3 py-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-ink">{titleCase(operation.operation)}</p>
                    <StatusBadge status={operation.status} />
                  </div>
                  <p className="mt-1 truncate font-mono text-[10px] text-accent-bright">
                    {operation.external_id ?? operation.id}
                  </p>
                  <p className="mt-1 text-[10px] text-muted">
                    {operation.latency_ms} ms · {formatDate(operation.created_at)}
                  </p>
                  {operation.error ? (
                    <p className="mt-1 line-clamp-2 text-[10px] text-rose">{operation.error}</p>
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted">
              {progress.incidentId
                ? 'No Hindsight operations have been returned for this demo yet.'
                : 'Create the demo incident to begin collecting operation records.'}
            </p>
          )}
          {analysis ? (
            <div className="mt-3 flex flex-wrap gap-2 border-t border-line/70 pt-3">
              {analysis.memory.recall_operation_id ? (
                <Badge variant="info">Recall ID · {analysis.memory.recall_operation_id}</Badge>
              ) : null}
              {analysis.reflection?.operation_id ? (
                <Badge variant="accent">Reflect ID · {analysis.reflection.operation_id}</Badge>
              ) : null}
              {syncOperationId ? <Badge variant="success">Retain ID · {syncOperationId}</Badge> : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="space-y-4">
        <StepShell
          index={0}
          state={stepStates[0]}
          action={
            !progress.incidentId ? (
              <Button
                variant="primary"
                size="sm"
                loading={createIncident.isPending}
                disabled={busy && !createIncident.isPending}
                onClick={() => void createInitialIncident()}
              >
                Create incident
              </Button>
            ) : (
              <Badge variant="success">Created</Badge>
            )
          }
        >
          {progress.incidentId ? (
            <div className="rounded-xl border border-line/80 bg-surface/40 px-3.5 py-3 text-xs">
              <p className="font-medium text-ink">{incident?.title ?? DEMO_INCIDENT.title}</p>
              <p className="mt-1 text-muted">
                <span className="font-mono text-subtle">{progress.incidentId}</span> ·{' '}
                {DEMO_INCIDENT.service} · {DEMO_INCIDENT.environment} · {DEMO_INCIDENT.severity}
              </p>
              {incidentQuery.isFetching ? (
                <p className="mt-1 text-[11px] text-muted">Loading stored incident…</p>
              ) : null}
            </div>
          ) : null}
        </StepShell>

        <StepShell
          index={1}
          state={stepStates[1]}
          action={
            analysis ? (
              <Badge variant="success">Analyzed</Badge>
            ) : (
              <Button
                variant="primary"
                size="sm"
                loading={analyzeIncident.isPending}
                disabled={!progress.incidentId || busy}
                onClick={() => void runInitialAnalysis()}
              >
                Analyze with memory
              </Button>
            )
          }
        >
          {analysis ? (
            <div className="space-y-3">
              <p className="text-sm leading-relaxed text-subtle">{analysis.summary}</p>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="accent" dot>
                  {analysis.memory.retrieved_memories} memories recalled
                </Badge>
                <Badge variant="info" dot>
                  {analysis.memory.relevant_experiences} relevant experience
                  {analysis.memory.relevant_experiences === 1 ? '' : 's'}
                </Badge>
                <Badge variant="muted">Bank {analysis.memory.bank_id}</Badge>
                <Badge variant="muted">
                  Reflection {analysis.memory.reflection_included ? 'included' : 'not requested'}
                </Badge>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted">
              Hindsight recall runs inside the analysis call. It retrieves prior incidents, applies
              deterministic failure rules, and builds provenance-labeled guidance.
            </p>
          )}
        </StepShell>

        <StepShell
          index={2}
          state={stepStates[2]}
          action={
            progress.reviewedFailed ? (
              <Badge variant="success">Reviewed</Badge>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                disabled={!analysis}
                onClick={() => setProgress((current) => ({ ...current, reviewedFailed: true }))}
              >
                Confirm review
              </Button>
            )
          }
        >
          {analysis ? (
            flaggedInInitial ? (
              <div className="space-y-3">
                {failedRiskyActions.map((action, index) => (
                  <div
                    key={`${action.action}-${index}`}
                    className="rounded-xl border border-rose/25 bg-rose/[0.035] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-ink">{action.action}</p>
                      <RiskBadge level={action.risk_level} />
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-subtle">{action.reason}</p>
                    {action.related_incident_ids.length ? (
                      <p className="mt-1.5 font-mono text-[10px] text-muted">
                        {action.related_incident_ids.join(' · ')}
                      </p>
                    ) : null}
                  </div>
                ))}
                {failedRecommendations.map((recommendation) => (
                  <div
                    key={recommendation.action}
                    className="rounded-xl border border-rose/25 bg-rose/[0.035] p-3.5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-ink">{recommendation.action}</p>
                      <Badge variant="danger">Previously failed</Badge>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-subtle">
                      {recommendation.rationale}
                    </p>
                  </div>
                ))}
                {failureFindings.map((finding) => (
                  <div
                    key={`${finding.rule_id}-${finding.description}`}
                    className="rounded-xl border border-amber/20 bg-amber/[0.035] p-3.5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <RiskBadge level={finding.level} />
                      <span className="text-xs font-medium text-ink">
                        {titleCase(finding.category)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-subtle">{finding.description}</p>
                  </div>
                ))}
              </div>
            ) : (
              <Alert tone="warning" title="No previously failed action was explicitly flagged">
                The analysis did not surface a repeated failed remediation for this run. Inspect the risk
                findings in the Incident Workspace before continuing.
              </Alert>
            )
          ) : (
            <p className="text-xs text-muted">Complete the analysis to inspect failure evidence.</p>
          )}
        </StepShell>

        <StepShell
          index={3}
          state={stepStates[3]}
          action={
            progress.reviewedAlternatives ? (
              <Badge variant="success">Reviewed</Badge>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                disabled={!progress.reviewedFailed}
                onClick={() =>
                  setProgress((current) => ({ ...current, reviewedAlternatives: true }))
                }
              >
                Confirm alternatives
              </Button>
            )
          }
        >
          {analysis ? (
            <div className="space-y-2.5">
              {[...analysis.recommendations]
                .sort((a, b) => a.priority - b.priority)
                .slice(0, 3)
                .map((recommendation) => (
                  <div
                    key={`${recommendation.action}-${recommendation.priority}`}
                    className="rounded-xl border border-line/80 bg-surface/40 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-ink">{recommendation.action}</p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {recommendation.historically_failed ? (
                          <Badge variant="danger">Previously failed</Badge>
                        ) : (
                          <Badge variant="success">Historical: {recommendation.historical_status}</Badge>
                        )}
                        <RiskBadge level={recommendation.risk_level} />
                      </div>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-subtle">
                      {recommendation.rationale}
                    </p>
                    {recommendation.prerequisites.length ? (
                      <p className="mt-2 text-[11px] text-muted">
                        Prerequisites: {recommendation.prerequisites.join(' · ')}
                      </p>
                    ) : null}
                  </div>
                ))}
              {analysis.recommendations.length === 0 ? (
                <Alert tone="warning" title="No recommendations were returned">
                  Review missing evidence in the Incident Workspace before choosing a remediation.
                </Alert>
              ) : null}
            </div>
          ) : (
            <p className="text-xs text-muted">Complete the analysis to review safer alternatives.</p>
          )}
        </StepShell>

        <StepShell
          index={4}
          state={stepStates[4]}
          action={
            feedbackRecorded ? (
              <Badge variant="success">Feedback recorded</Badge>
            ) : (
              <Button
                variant="primary"
                size="sm"
                loading={recordFeedback.isPending}
                disabled={!progress.reviewedAlternatives || busy}
                onClick={() => void submitDemoFeedback()}
              >
                Submit synthetic demo feedback
              </Button>
            )
          }
        >
          <div className="rounded-xl border border-line/80 bg-surface/40 p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium text-ink">Attempted: {DEMO_FEEDBACK.attempted_action}</p>
              <Badge variant="danger">Outcome: failed</Badge>
            </div>
            <p className="mt-2 leading-relaxed text-subtle">{DEMO_FEEDBACK.actual_outcome}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {DEMO_FEEDBACK.side_effects.map((effect) => (
                <Badge key={effect} variant="warning">
                  {effect}
                </Badge>
              ))}
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              Retain this synthetic demo outcome as an unverified experience so future recalls can consider the same failed restart.
            </p>
          </div>
        </StepShell>

        <StepShell
          index={5}
          state={stepStates[5]}
          action={
            memorySynced ? (
              <Badge variant="success">Retained</Badge>
            ) : feedbackRecorded ? (
              <Button
                variant="secondary"
                size="sm"
                loading={retryFeedbackSync.isPending}
                disabled={busy}
                onClick={() => void retryDemoFeedbackSync()}
              >
                Retry Hindsight sync
              </Button>
            ) : null
          }
        >
          {!feedbackRecorded ? (
            <p className="text-xs text-muted">Record synthetic demo feedback first.</p>
          ) : memorySynced ? (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald/25 bg-emerald/[0.04] p-3.5">
              <CheckCircle2 className="h-4 w-4 text-emerald" />
              <p className="text-xs text-subtle">
                Hindsight accepted the feedback. Local record and memory document are linked.
              </p>
              <div className="flex w-full flex-wrap items-center gap-1.5 pt-1">
                <Badge variant="success" dot>
                  sync {localFeedback?.memory_sync.status ?? 'synced'}
                </Badge>
                {syncDocumentId ? (
                  <span className="font-mono text-[10px] text-muted">doc {syncDocumentId}</span>
                ) : null}
                {syncOperationId ? (
                  <span className="font-mono text-[10px] text-muted">op {syncOperationId}</span>
                ) : null}
                {latestFeedback ? (
                  <span className="text-[10px] text-muted">
                    recorded {formatDate(latestFeedback.created_at)}
                  </span>
                ) : null}
              </div>
            </div>
          ) : (
            <Alert tone="warning" title="Feedback saved locally, but Hindsight sync failed">
              {syncError || 'The local record is preserved. Retry the sync before starting the follow-up.'}
            </Alert>
          )}
        </StepShell>

        <StepShell
          index={6}
          state={stepStates[6]}
          action={
            followUpAnalysis ? (
              <Button
                variant="outline"
                size="sm"
                loading={analyzeIncident.isPending}
                disabled={!memorySynced || busy}
                onClick={() => void rerunFollowUp()}
              >
                Re-analyze follow-up
              </Button>
            ) : (
              <Button
                variant="primary"
                size="sm"
                loading={createIncident.isPending || analyzeIncident.isPending}
                disabled={!feedbackRecorded || !memorySynced || busy}
                onClick={() => void runFollowUp()}
              >
                {progress.followUpIncidentId ? 'Analyze follow-up' : 'Create & analyze follow-up'}
              </Button>
            )
          }
        >
          {progress.followUpIncidentId || followUpAnalysis ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-line/80 bg-surface/40 px-3.5 py-3 text-xs">
                <p className="font-medium text-ink">
                  {followUpIncident?.title ?? DEMO_FOLLOW_UP_INCIDENT.title}
                </p>
                <p className="mt-1 text-muted">
                  {DEMO_FOLLOW_UP_INCIDENT.service} · {DEMO_FOLLOW_UP_INCIDENT.environment} · Redis{' '}
                  {DEMO_FOLLOW_UP_INCIDENT.software_versions.redis}
                </p>
                {progress.followUpIncidentId ? (
                  <p className="mt-1 font-mono text-[10px] text-subtle">
                    {progress.followUpIncidentId}
                  </p>
                ) : null}
              </div>
              {followUpAnalysis ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="accent" dot>
                    {followUpAnalysis.memory.retrieved_memories} memories recalled
                  </Badge>
                  <Badge variant="info" dot>
                    {followUpAnalysis.memory.relevant_experiences} relevant experience
                    {followUpAnalysis.memory.relevant_experiences === 1 ? '' : 's'}
                  </Badge>
                  {retainedSeen ? (
                    <Badge variant="success" dot>
                      Retained demo feedback retrieved
                    </Badge>
                  ) : (
                    <Badge variant="warning">New feedback not yet cited</Badge>
                  )}
                </div>
              ) : (
                <p className="text-xs text-muted">
                  The follow-up incident is stored. Run its analysis to observe the new recall.
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-muted">
              Create a similar follow-up incident after feedback is synced. NeverTwice will retrieve
              from the updated memory bank.
            </p>
          )}
        </StepShell>

        <StepShell index={7} state={stepStates[7]}>
          {followUpAnalysis ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-line/80 bg-surface/40 p-3.5">
                  <p className="text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                    Initial analysis
                  </p>
                  <dl className="mt-2 space-y-1.5 text-xs">
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted">Memories recalled</dt>
                      <dd className="tabular font-medium text-ink">{initialRecalled}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted">Relevant experiences</dt>
                      <dd className="tabular font-medium text-ink">{initialRelevant}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted">Failed action flagged</dt>
                      <dd className="font-medium text-ink">{flaggedInInitial ? 'Yes' : 'No'}</dd>
                    </div>
                  </dl>
                </div>
                <div className="rounded-xl border border-accent/25 bg-accent/[0.045] p-3.5">
                  <p className="text-[10px] font-semibold tracking-[0.14em] text-accent-bright uppercase">
                    Follow-up analysis
                  </p>
                  <dl className="mt-2 space-y-1.5 text-xs">
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted">Memories recalled</dt>
                      <dd className="tabular font-medium text-ink">{followRecalled}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted">Relevant experiences</dt>
                      <dd className="tabular font-medium text-ink">{followRelevant}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted">Failed action flagged</dt>
                      <dd className="font-medium text-ink">{flaggedInFollowUp ? 'Yes' : 'No'}</dd>
                    </div>
                  </dl>
                </div>
              </div>

              {retainedSeen ? (
                <Alert tone="success" title="The follow-up recall included the new synthetic demo feedback">
                    The memory-aware analysis retrieved the new demo record, which is not labeled as engineer-verified evidence.
                </Alert>
              ) : (
                <Alert tone="info" title="The new feedback is retained, but not yet cited in this recall">
                  Hindsight accepted the retain operation. Indexing can lag behind writes; re-run the
                  follow-up analysis to check whether the new experience appears in retrieval.
                </Alert>
              )}

              <div className="rounded-xl border border-line/80 bg-surface/40 p-3.5">
                <p className="text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                  Follow-up operator summary
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-subtle">
                  {followUpAnalysis.summary}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {progress.followUpIncidentId ? (
                    <Link
                      to={`/incidents/${progress.followUpIncidentId}`}
                      className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                    >
                      Open follow-up workspace <RefreshCw className="h-3.5 w-3.5" />
                    </Link>
                  ) : null}
                  <Button
                    variant="outline"
                    size="sm"
                    icon={<BrainCircuit className="h-3.5 w-3.5" />}
                    loading={analyzeIncident.isPending}
                    disabled={!progress.followUpIncidentId || !memorySynced || busy}
                    onClick={() => void rerunFollowUp()}
                  >
                    Re-run follow-up analysis
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted">
              Complete the follow-up analysis to compare the recall context and retained feedback.
            </p>
          )}
        </StepShell>
      </div>

      <Card className="border-line/80">
        <CardHeader
          title="What this demonstrates"
          description="A closed loop between incident response, clearly labeled demo feedback, and persistent memory."
          icon={<ShieldAlert className="h-4 w-4" />}
        />
        <CardContent className="grid gap-3 md:grid-cols-3">
          {[
            {
              icon: Database,
              title: 'Recall before reasoning',
              text: 'Hindsight retrieves relevant prior experiences before the model drafts guidance.',
            },
            {
              icon: PlayCircle,
              title: 'Failure-aware recommendations',
              text: 'Deterministic checks flag repeated failed remediation and context mismatches.',
            },
            {
              icon: Repeat2,
              title: 'Feedback changes memory',
              text: 'Synthetic demo feedback is marked separately from engineer-verified experience and can influence later analyses.',
            },
          ].map((item) => {
            const Icon = item.icon
            return (
              <div key={item.title} className="rounded-xl border border-line/80 bg-surface/40 p-4">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-accent/25 bg-accent/10 text-accent-bright">
                  <Icon className="h-4 w-4" />
                </div>
                <p className="mt-3 text-sm font-medium text-ink">{item.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted">{item.text}</p>
              </div>
            )
          })}
        </CardContent>
      </Card>
    </div>
  )
}
