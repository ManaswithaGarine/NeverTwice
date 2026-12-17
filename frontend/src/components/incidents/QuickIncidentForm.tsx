import { ArrowUpRight, Sparkles } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'

import { DEMO_INCIDENT } from '../../lib/demo'
import type { IncidentCreate, Severity } from '../../lib/types'
import { toLines } from '../../lib/utils'
import { Button } from '../ui/Button'
import { Field, Input, SelectInput, Textarea } from '../ui/Form'

export function QuickIncidentForm({
  onSubmit,
  loading = false,
}: {
  onSubmit: (payload: IncidentCreate) => Promise<void> | void
  loading?: boolean
}) {
  const [title, setTitle] = useState('')
  const [service, setService] = useState('')
  const [environment, setEnvironment] = useState('production')
  const [severity, setSeverity] = useState<Severity>('high')
  const [symptoms, setSymptoms] = useState('')
  const [error, setError] = useState('')

  const fillDemo = () => {
    setTitle(DEMO_INCIDENT.title)
    setService(DEMO_INCIDENT.service)
    setEnvironment(DEMO_INCIDENT.environment)
    setSeverity(DEMO_INCIDENT.severity)
    setSymptoms(DEMO_INCIDENT.error_symptoms.join('\n'))
    setError('')
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (title.trim().length < 3 || !service.trim() || !toLines(symptoms).length) {
      setError('Add a title, service, and at least one error symptom.')
      return
    }
    setError('')
    await onSubmit({
      title: title.trim(),
      service: service.trim(),
      environment,
      severity,
      error_symptoms: toLines(symptoms),
      logs: [],
      infrastructure_config: {},
      software_versions: {},
      additional_context: null,
      tags: ['quick-intake'],
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted">Capture the essentials now; enrich details in the workspace.</p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-[11px]"
          icon={<Sparkles className="h-3 w-3" />}
          onClick={fillDemo}
        >
          Prefill demo
        </Button>
      </div>
      <Field label="Title" htmlFor="quick-title" required>
        <Input
          id="quick-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Redis OOM after traffic spike"
          maxLength={240}
          autoComplete="off"
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Service" htmlFor="quick-service" required>
          <Input
            id="quick-service"
            value={service}
            onChange={(event) => setService(event.target.value)}
            placeholder="payments-cache"
            autoComplete="off"
          />
        </Field>
        <Field label="Environment" htmlFor="quick-environment">
          <SelectInput
            id="quick-environment"
            value={environment}
            onChange={(event) => setEnvironment(event.target.value)}
          >
            <option value="production">production</option>
            <option value="staging">staging</option>
            <option value="development">development</option>
          </SelectInput>
        </Field>
      </div>
      <Field label="Severity" htmlFor="quick-severity">
        <SelectInput
          id="quick-severity"
          value={severity}
          onChange={(event) => setSeverity(event.target.value as Severity)}
          className="capitalize"
        >
          <option value="low">low</option>
          <option value="medium">medium</option>
          <option value="high">high</option>
          <option value="critical">critical</option>
        </SelectInput>
      </Field>
      <Field label="Error symptoms" htmlFor="quick-symptoms" required hint="One symptom per line.">
        <Textarea
          id="quick-symptoms"
          value={symptoms}
          onChange={(event) => setSymptoms(event.target.value)}
          rows={2}
          className="font-mono text-xs"
          placeholder="OOM command not allowed when used memory > 'maxmemory'"
        />
      </Field>
      {error ? <p className="text-xs text-rose">{error}</p> : null}
      <Button type="submit" variant="primary" className="w-full" loading={loading}>
        Create incident
      </Button>
      <Link
        to="/incidents"
        className="flex items-center justify-center gap-1 text-[11px] text-muted transition-colors hover:text-accent-bright"
      >
        Open full structured intake <ArrowUpRight className="h-3 w-3" />
      </Link>
    </form>
  )
}
