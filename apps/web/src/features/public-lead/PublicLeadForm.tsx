import { Check, CheckCircle2, LoaderCircle, Phone, Send } from "lucide-react"
import { useState, type FormEvent } from "react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import {
  publicPhoneDisplay,
  publicPhoneNumber,
} from "@/features/public-site/public-site.constants"
import { ScrollReveal } from "@/features/public-site/ScrollReveal"
import { submitPublicLead } from "@/features/public-lead.api"
import type { PublicServicePrice } from "@/features/public-site/public-service-prices.api"
import {
  calculateLeadEstimate,
  type PublicLeadEstimateRules,
} from "@/features/workspace/lead-estimate.api"

export const PublicLeadForm = ({
  selectedService,
  serviceOptions,
  estimateRules,
  onSelectService,
}: {
  selectedService: string
  serviceOptions: PublicServicePrice[]
  estimateRules?: PublicLeadEstimateRules | null
  onSelectService: (service: string) => void
}) => {
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [task, setTask] = useState("")
  const [business, setBusiness] = useState("")
  const [materials, setMaterials] = useState("")
  const [requestedTimeline, setRequestedTimeline] = useState("")
  const [pageCount, setPageCount] = useState("0")
  const [featureCount, setFeatureCount] = useState("0")
  const [integrationCount, setIntegrationCount] = useState("0")
  const [website, setWebsite] = useState("")
  const [consent, setConsent] = useState(false)
  const [consentError, setConsentError] = useState(false)
  const [pending, setPending] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const selectedServiceItem = serviceOptions.find((service) => service.title === selectedService)
  const selectedServicePrice = selectedServiceItem?.promotionPriceKopecks ?? selectedServiceItem?.priceKopecks ?? null
  const estimate = calculateLeadEstimate({
    rules: estimateRules,
    servicePriceKopecks: selectedServicePrice,
    pageCount: Number(pageCount) || 0,
    featureCount: Number(featureCount) || 0,
    integrationCount: Number(integrationCount) || 0,
  })

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    setConsentError(false)

    if (!consent) {
      setConsentError(true)
      return
    }

    setPending(true)
    try {
      const fullTask = [
        selectedService ? `Интересует услуга: ${selectedService}.` : "",
        task.trim(),
        business.trim() ? `Сфера деятельности: ${business.trim()}.` : "",
        materials ? `Материалы: ${materials}.` : "",
        requestedTimeline ? `Желаемый срок: ${requestedTimeline}.` : "",
      ]
        .filter(Boolean)
        .join("\n\n")
      const utmSource = new URLSearchParams(window.location.search)
        .get("utm_source")
        ?.toLowerCase()
      const normalizedUtmSource =
        utmSource === "vk" || utmSource === "vkontakte"
          ? "vk"
          : utmSource === "max"
            ? "max"
            : undefined
      const result = await submitPublicLead({
        name,
        phone,
        task: fullTask,
        servicePriceItemId: selectedServiceItem?.id ?? null,
        brief: {
          pageCount: Number(pageCount) || 0,
          featureCount: Number(featureCount) || 0,
          integrationCount: Number(integrationCount) || 0,
          business: business.trim(),
          materials,
          requestedTimeline,
        },
        consent: true,
        website,
        ...(normalizedUtmSource ? { utmSource: normalizedUtmSource } : {}),
      })
      if (!result?.submitted) throw new Error("Заявка не подтверждена.")
      setSubmitted(true)
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Не удалось отправить заявку. Попробуйте ещё раз."
      )
    } finally {
      setPending(false)
    }
  }

  const resetForm = () => {
    setName("")
    setPhone("")
    setTask("")
    setBusiness("")
    setMaterials("")
    setRequestedTimeline("")
    setPageCount("0")
    setFeatureCount("0")
    setIntegrationCount("0")
    setWebsite("")
    setConsent(false)
    setConsentError(false)
    setError(null)
    setSubmitted(false)
    onSelectService("")
  }

  return (
    <section
      className="public-contact-section"
      id="contact"
      aria-labelledby="contact-title"
    >
      <div className="public-section-inner public-contact-layout">
        <ScrollReveal className="public-contact-reveal" preset="drift-left">
          <div className="public-contact-copy">
            <p className="public-eyebrow">СЛЕДУЮЩИЙ ШАГ — ЗА ВАМИ</p>
            <h2 id="contact-title">Расскажите, какой сайт вам нужен</h2>
            <p>
              Опишите задачу своими словами. Обсудим формат, объём страниц и
              подходящий вариант из прайса.
            </p>
            <a
              className="public-contact-phone"
              href={`tel:${publicPhoneNumber}`}
            >
              <Phone aria-hidden="true" />
              <span>
                <small>Можно позвонить напрямую</small>
                <strong>{publicPhoneDisplay}</strong>
              </span>
            </a>
            <p className="public-contact-note">
              Данные из формы сохраняются в закрытой рабочей зоне и используются
              для ответа на заявку.
            </p>
          </div>
        </ScrollReveal>

        <ScrollReveal
          className="public-contact-reveal"
          preset="bloom"
          delay={0.12}
        >
          <Card className="public-form-card">
            <CardHeader className="public-form-card-header">
              <p className="public-eyebrow">БЕЗ ОБЯЗАТЕЛЬСТВ</p>
              <CardTitle>Обсудить проект</CardTitle>
            </CardHeader>
            <CardContent className="public-form-card-content">
              {submitted ? (
                <div
                  className="grid justify-items-center gap-4 py-5 text-center"
                  role="status"
                  aria-live="polite"
                >
                  <span className="grid size-14 place-items-center rounded-full bg-emerald-100 text-emerald-700">
                    <CheckCircle2 aria-hidden="true" size={28} />
                  </span>
                  <div className="grid gap-1">
                    <h3 className="text-xl font-semibold">Заявка отправлена</h3>
                    <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
                      Спасибо! Свяжусь с вами по указанному номеру и уточню
                      детали.
                    </p>
                  </div>
                  <div className="grid w-full gap-2 sm:max-w-sm">
                    <Button asChild className="h-12 rounded-xl">
                      <a href={`tel:${publicPhoneNumber}`}>
                        <Phone data-icon="inline-start" />
                        Позвонить напрямую
                      </a>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11 rounded-xl"
                      onClick={resetForm}
                    >
                      Отправить ещё одну заявку
                    </Button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit}>
                  <FieldGroup className="gap-4">
                    <Field>
                      <FieldLabel htmlFor="request-name">
                        Как к вам обращаться
                      </FieldLabel>
                      <Input
                        id="request-name"
                        name="name"
                        autoComplete="name"
                        maxLength={120}
                        placeholder="Ваше имя"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        required
                      />
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="request-phone">
                        Номер телефона
                      </FieldLabel>
                      <Input
                        id="request-phone"
                        name="phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        maxLength={32}
                        pattern="\+?[0-9()\s.-]+"
                        title="Введите номер с цифрами, пробелами и знаками + ( ) - ."
                        placeholder="+7 900 000-00-00"
                        value={phone}
                        onChange={(event) => setPhone(event.target.value)}
                        required
                      />
                      <FieldDescription>
                        Укажите номер с кодом страны, чтобы я мог ответить.
                      </FieldDescription>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="request-service">
                        Какой формат интересует? (необязательно)
                      </FieldLabel>
                      <NativeSelect
                        id="request-service"
                        name="service"
                        value={selectedService}
                        onChange={(event) =>
                          onSelectService(event.target.value)
                        }
                      >
                        <NativeSelectOption value="">
                          Пока не выбрал(-а)
                        </NativeSelectOption>
                        {serviceOptions.map((service) => (
                          <NativeSelectOption key={service.id} value={service.title}>
                            {service.title}
                          </NativeSelectOption>
                        ))}
                      </NativeSelect>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="request-task">
                        Что нужно сделать?
                      </FieldLabel>
                      <Textarea
                        id="request-task"
                        name="task"
                        rows={4}
                        maxLength={1200}
                        placeholder="Например: сайт для студии, портфолио или страница услуги…"
                        value={task}
                        onChange={(event) => setTask(event.target.value)}
                        required
                      />
                    </Field>

                    <details className="public-request-details">
                      <summary>
                        Добавить детали для точной оценки (необязательно)
                      </summary>
                      <div className="public-request-details-content">
                        <FieldGroup className="grid gap-3 sm:grid-cols-3">
                          <Field>
                            <FieldLabel htmlFor="request-page-count">Страниц</FieldLabel>
                            <Input id="request-page-count" type="number" min={0} max={50} value={pageCount} onChange={(event) => setPageCount(event.target.value)} />
                          </Field>
                          <Field>
                            <FieldLabel htmlFor="request-feature-count">Дополнительных функций</FieldLabel>
                            <Input id="request-feature-count" type="number" min={0} max={30} value={featureCount} onChange={(event) => setFeatureCount(event.target.value)} />
                          </Field>
                          <Field>
                            <FieldLabel htmlFor="request-integration-count">Интеграций</FieldLabel>
                            <Input id="request-integration-count" type="number" min={0} max={20} value={integrationCount} onChange={(event) => setIntegrationCount(event.target.value)} />
                          </Field>
                        </FieldGroup>
                        <Field>
                          <FieldLabel htmlFor="request-business">
                            Чем занимается ваш бизнес?
                          </FieldLabel>
                          <Input
                            id="request-business"
                            name="business"
                            maxLength={100}
                            placeholder="Например: студия, магазин, ремонт техники"
                            value={business}
                            onChange={(event) =>
                              setBusiness(event.target.value)
                            }
                          />
                        </Field>

                        <Field>
                          <FieldLabel htmlFor="request-materials">
                            Материалы для сайта
                          </FieldLabel>
                          <NativeSelect
                            id="request-materials"
                            name="materials"
                            value={materials}
                            onChange={(event) =>
                              setMaterials(event.target.value)
                            }
                          >
                            <NativeSelectOption value="">
                              Пока не знаю
                            </NativeSelectOption>
                            <NativeSelectOption value="тексты и изображения готовы">
                              Тексты и изображения готовы
                            </NativeSelectOption>
                            <NativeSelectOption value="часть материалов готова">
                              Есть часть материалов
                            </NativeSelectOption>
                            <NativeSelectOption value="материалы нужно подготовить">
                              Материалы нужно подготовить
                            </NativeSelectOption>
                          </NativeSelect>
                        </Field>

                        <Field>
                          <FieldLabel htmlFor="request-timeline">
                            Когда нужен сайт?
                          </FieldLabel>
                          <NativeSelect
                            id="request-timeline"
                            name="timeline"
                            value={requestedTimeline}
                            onChange={(event) =>
                              setRequestedTimeline(event.target.value)
                            }
                          >
                            <NativeSelectOption value="">
                              Срок пока не определён
                            </NativeSelectOption>
                            <NativeSelectOption value="желательно как можно скорее">
                              Желательно как можно скорее
                            </NativeSelectOption>
                            <NativeSelectOption value="в течение месяца">
                              В течение месяца
                            </NativeSelectOption>
                            <NativeSelectOption value="срок гибкий">
                              Срок гибкий
                            </NativeSelectOption>
                          </NativeSelect>
                        </Field>
                      </div>
                    </details>

                    {estimate && estimateRules?.enabled && (
                      <aside className="rounded-xl border border-primary/20 bg-primary/5 p-4" aria-live="polite">
                        <p className="text-sm font-semibold">Предварительный ориентир</p>
                        <p className="mt-1 text-sm">Около {new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB", maximumFractionDigits: 2 }).format(Number(estimate.amountKopecks) / 100)} · примерно {estimate.workDays} раб. дн.</p>
                        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{estimateRules.disclaimer}</p>
                      </aside>
                    )}

                    <Field
                      orientation="horizontal"
                      data-invalid={consentError || undefined}
                    >
                      <Checkbox
                        id="request-consent"
                        name="consent"
                        checked={consent}
                        onCheckedChange={(checked) => {
                          setConsent(checked === true)
                          if (checked) setConsentError(false)
                        }}
                        aria-invalid={consentError}
                      />
                      <FieldContent>
                        <FieldLabel
                          htmlFor="request-consent"
                          className="font-normal"
                        >
                          Согласен(на), чтобы со мной связались по этой заявке.
                        </FieldLabel>
                        {consentError ? (
                          <FieldDescription className="text-destructive">
                            Отметьте согласие, чтобы отправить заявку.
                          </FieldDescription>
                        ) : (
                          <FieldDescription>
                            Имя, телефон и описание запроса (в том числе
                            необязательные детали) сохраняются в закрытой
                            рабочей зоне для ответа. Подробности — в{" "}
                            <a
                              className="public-inline-privacy-link"
                              href="/privacy"
                              target="_blank"
                              rel="noreferrer"
                            >
                              информации о данных
                            </a>
                            .
                          </FieldDescription>
                        )}
                      </FieldContent>
                    </Field>

                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -left-[10000px] h-px w-px overflow-hidden"
                    >
                      <label htmlFor="request-website">
                        Оставьте поле пустым
                      </label>
                      <Input
                        id="request-website"
                        name="website"
                        autoComplete="off"
                        tabIndex={-1}
                        value={website}
                        onChange={(event) => setWebsite(event.target.value)}
                      />
                    </div>

                    {error && (
                      <p
                        className="rounded-xl border border-destructive/20 bg-destructive/5 p-3 text-sm leading-relaxed text-destructive"
                        role="alert"
                      >
                        {error}
                      </p>
                    )}

                    <Button
                      type="submit"
                      disabled={pending}
                      className="h-12 w-full rounded-xl text-base font-semibold shadow-md shadow-primary/20"
                    >
                      {pending ? (
                        <LoaderCircle
                          data-icon="inline-start"
                          className="animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <Send data-icon="inline-start" />
                      )}
                      {pending ? "Отправляем…" : "Отправить заявку"}
                    </Button>
                  </FieldGroup>
                </form>
              )}
            </CardContent>
          </Card>
        </ScrollReveal>
      </div>
      <ScrollReveal className="public-reveal" preset="rise" delay={0.1}>
        <p className="public-contact-privacy">
          <Check aria-hidden="true" />
          Без публикации ваших контактов
        </p>
      </ScrollReveal>
    </section>
  )
}
