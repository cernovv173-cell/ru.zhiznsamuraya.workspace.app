import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  getLeadEstimateRules,
  saveLeadEstimateRules,
  type LeadEstimateRules,
} from "@/features/workspace/lead-estimate.api"
import { rublesToKopecks } from "@/features/workspace/workspace.api"

const amountFields = [
  ["baseAmountKopecks", "Базовая часть, ₽"],
  ["amountPerPageKopecks", "За каждую страницу, ₽"],
  ["amountPerFeatureKopecks", "За каждую функцию, ₽"],
  ["amountPerIntegrationKopecks", "За каждую интеграцию, ₽"],
] as const

const dayFields = [
  ["baseWorkDays", "Базовый срок, дней"],
  ["workDaysPerPage", "На страницу, дней"],
  ["workDaysPerFeature", "На функцию, дней"],
  ["workDaysPerIntegration", "На интеграцию, дней"],
] as const

type EstimateDraft = {
  enabled: boolean
  baseAmountKopecks: string
  amountPerPageKopecks: string
  amountPerFeatureKopecks: string
  amountPerIntegrationKopecks: string
  baseWorkDays: string
  workDaysPerPage: string
  workDaysPerFeature: string
  workDaysPerIntegration: string
}

const amountToRubles = (value: string | null) => {
  if (!value) return ""
  const kopecks = BigInt(value)
  return `${kopecks / 100n}.${(kopecks % 100n).toString().padStart(2, "0")}`
}

const toDraft = (rules: LeadEstimateRules): EstimateDraft => ({
  enabled: rules.enabled,
  baseAmountKopecks: amountToRubles(rules.baseAmountKopecks),
  amountPerPageKopecks: amountToRubles(rules.amountPerPageKopecks),
  amountPerFeatureKopecks: amountToRubles(rules.amountPerFeatureKopecks),
  amountPerIntegrationKopecks: amountToRubles(
    rules.amountPerIntegrationKopecks
  ),
  baseWorkDays: rules.baseWorkDays?.toString() ?? "",
  workDaysPerPage: rules.workDaysPerPage?.toString() ?? "",
  workDaysPerFeature: rules.workDaysPerFeature?.toString() ?? "",
  workDaysPerIntegration: rules.workDaysPerIntegration?.toString() ?? "",
})

export const LeadEstimateSettings = () => {
  const query = useQuery({
    queryKey: ["lead-estimate-rules"],
    queryFn: getLeadEstimateRules,
  })

  if (query.isError) {
    return (
      <Card className="workspace-panel border-primary/20">
        <CardHeader className="border-b border-border/70 px-5 py-4">
          <p className="eyebrow">САЙТ-БРИФ</p>
          <CardTitle className="mt-1 text-lg">Предварительная оценка</CardTitle>
        </CardHeader>
        <CardContent className="p-5">
          <p role="alert" className="text-sm text-destructive">
            Не удалось загрузить настройки.
          </p>
        </CardContent>
      </Card>
    )
  }

  if (!query.data?.rules) {
    return (
      <Card className="workspace-panel border-primary/20">
        <CardHeader className="border-b border-border/70 px-5 py-4">
          <p className="eyebrow">САЙТ-БРИФ</p>
          <CardTitle className="mt-1 text-lg">Предварительная оценка</CardTitle>
        </CardHeader>
        <CardContent className="p-5 text-sm text-muted-foreground">
          Загружаю настройки оценки…
        </CardContent>
      </Card>
    )
  }

  return (
    <LoadedLeadEstimateSettings
      key={JSON.stringify(query.data.rules)}
      initialRules={query.data.rules}
    />
  )
}

const LoadedLeadEstimateSettings = ({
  initialRules,
}: {
  initialRules: LeadEstimateRules
}) => {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<EstimateDraft>(() => toDraft(initialRules))

  const mutation = useMutation({
    mutationFn: saveLeadEstimateRules,
    onSuccess: async (result) => {
      if (!result) return
      const { rules } = result
      setDraft(toDraft(rules))
      await queryClient.invalidateQueries({ queryKey: ["lead-estimate-rules"] })
      await queryClient.invalidateQueries({
        queryKey: ["public-lead-estimate-rules"],
      })
      toast.success("Правила предварительной оценки сохранены.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось сохранить правила."
      ),
  })

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const amounts = Object.fromEntries(
      amountFields.map(([key]) => [
        key,
        draft[key].trim() ? rublesToKopecks(draft[key]) : null,
      ])
    ) as Pick<LeadEstimateRules, (typeof amountFields)[number][0]>
    if (
      amountFields.some(([key]) => draft[key].trim() && amounts[key] === null)
    ) {
      toast.error("Проверьте суммы: укажите рубли, например 12 500.")
      return
    }
    const days = Object.fromEntries(
      dayFields.map(([key]) => [
        key,
        draft[key].trim() ? Number(draft[key]) : null,
      ])
    ) as Pick<LeadEstimateRules, (typeof dayFields)[number][0]>
    if (
      dayFields.some(
        ([key]) =>
          draft[key].trim() &&
          (!Number.isInteger(days[key]) ||
            (days[key] ?? -1) < 0 ||
            (days[key] ?? 366) > 365)
      )
    ) {
      toast.error("Сроки должны быть целыми числами от 0 до 365 дней.")
      return
    }
    mutation.mutate({ enabled: draft.enabled, ...amounts, ...days })
  }

  return (
    <Card className="workspace-panel border-primary/20">
      <CardHeader className="border-b border-border/70 px-5 py-4">
        <p className="eyebrow">САЙТ-БРИФ</p>
        <CardTitle className="mt-1 text-lg">Предварительная оценка</CardTitle>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Значения пусты, пока вы их не зададите. Включите оценку только после
          заполнения всех ставок и сроков; посетителю будет показан ориентир, а
          не оферта.
        </p>
      </CardHeader>
      <CardContent className="p-5">
        <form className="grid gap-4" onSubmit={submit}>
          <FieldGroup className="grid gap-3 sm:grid-cols-2">
            {amountFields.map(([key, label]) => (
              <Field key={key}>
                <FieldLabel htmlFor={`estimate-${key}`}>{label}</FieldLabel>
                <Input
                  id={`estimate-${key}`}
                  inputMode="decimal"
                  placeholder="Укажите свою ставку"
                  value={draft[key]}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      [key]: event.target.value,
                    }))
                  }
                />
              </Field>
            ))}
            {dayFields.map(([key, label]) => (
              <Field key={key}>
                <FieldLabel htmlFor={`estimate-${key}`}>{label}</FieldLabel>
                <Input
                  id={`estimate-${key}`}
                  inputMode="numeric"
                  placeholder="Укажите свой срок"
                  value={draft[key]}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      [key]: event.target.value,
                    }))
                  }
                />
              </Field>
            ))}
          </FieldGroup>
          <label className="flex items-center gap-3 rounded-xl border border-border/70 p-3 text-sm">
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  enabled: event.target.checked,
                }))
              }
              className="size-4 accent-primary"
            />
            Показывать предварительный ориентир в форме сайта
          </label>
          <Button className="w-fit rounded-xl" disabled={mutation.isPending}>
            {mutation.isPending ? "Сохраняем…" : "Сохранить оценку"}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
