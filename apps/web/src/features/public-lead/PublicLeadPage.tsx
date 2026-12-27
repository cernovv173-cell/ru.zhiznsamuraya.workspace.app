import { Link } from "@tanstack/react-router"
import {
  Check,
  CheckCircle2,
  LoaderCircle,
  LockKeyhole,
  Phone,
  Send,
} from "lucide-react"
import { useState, type FormEvent } from "react"

import { BrandMark } from "@/components/BrandMark"
import { SakuraBackground } from "@/components/SakuraBackground"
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
import { Textarea } from "@/components/ui/textarea"
import { submitPublicLead } from "@/features/public-lead.api"

const phoneNumber = "+79776160622"

export const PublicLeadPage = () => {
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [task, setTask] = useState("")
  const [website, setWebsite] = useState("")
  const [consent, setConsent] = useState(false)
  const [consentError, setConsentError] = useState(false)
  const [pending, setPending] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)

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
      const result = await submitPublicLead({
        name,
        phone,
        task,
        consent: true,
        website,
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
    setWebsite("")
    setConsent(false)
    setConsentError(false)
    setError(null)
    setSubmitted(false)
  }

  return (
    <main className="relative isolate flex min-h-svh flex-col overflow-hidden bg-[#262644] px-4 py-8 text-white sm:px-6 sm:py-12">
      <SakuraBackground tone="ink" />
      <div className="relative z-10 mx-auto grid w-full max-w-2xl flex-1 content-center gap-6">
        <header className="grid justify-items-center gap-4 text-center">
          <div className="flex items-center gap-3">
            <BrandMark className="brand-symbol-small" />
            <div className="text-left">
              <p className="text-sm font-semibold">Жизнь самурая</p>
              <p className="text-xs text-white/70">Создание сайтов</p>
            </div>
          </div>
          <div className="grid max-w-xl gap-2">
            <p className="eyebrow text-white/75">ВАШ ПРОЕКТ — МОЯ ЗАДАЧА</p>
            <h1 className="text-3xl leading-tight font-semibold tracking-tight text-balance text-white sm:text-4xl">
              Расскажите, какой сайт вам нужен
            </h1>
            <p className="text-sm leading-relaxed text-pretty text-white/80 sm:text-base">
              Опишите идею — обсудим задачу, подходящий формат и следующие шаги.
            </p>
          </div>
        </header>

        <Card className="overflow-hidden rounded-2xl border-border/70 bg-card/95 shadow-xl shadow-foreground/5">
          <CardHeader className="border-b border-border/70 bg-primary/5 px-5 py-5 sm:px-7">
            <p className="eyebrow">ПЕРВЫЙ ШАГ</p>
            <CardTitle className="text-xl sm:text-2xl">
              Оставить заявку
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 sm:p-7">
            {submitted ? (
              <div
                className="grid justify-items-center gap-4 py-5 text-center"
                role="status"
                aria-live="polite"
              >
                <span className="grid size-14 place-items-center rounded-full bg-emerald-100 text-emerald-700">
                  <CheckCircle2 size={28} aria-hidden="true" />
                </span>
                <div className="grid gap-1">
                  <h2 className="text-xl font-semibold">Заявка отправлена</h2>
                  <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
                    Спасибо! Свяжусь с вами по указанному номеру и обсудим
                    задачу.
                  </p>
                </div>
                <div className="grid w-full gap-2 sm:max-w-sm">
                  <Button asChild className="h-12 rounded-xl">
                    <a href={`tel:${phoneNumber}`}>
                      <Phone data-icon="inline-start" size={17} />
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
                <FieldGroup>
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
                    <FieldLabel htmlFor="request-task">
                      Что нужно сделать?
                    </FieldLabel>
                    <Textarea
                      id="request-task"
                      name="task"
                      rows={4}
                      maxLength={1800}
                      placeholder="Например: сайт для студии, портфолио, страница услуги…"
                      value={task}
                      onChange={(event) => setTask(event.target.value)}
                      required
                    />
                  </Field>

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
                          Имя, телефон и описание сохраняются в рабочей зоне и
                          используются для ответа на запрос.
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
                        size={17}
                        className="animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <Send data-icon="inline-start" size={17} />
                    )}
                    {pending ? "Отправляем…" : "Отправить заявку"}
                  </Button>
                </FieldGroup>
              </form>
            )}
          </CardContent>
        </Card>
      </div>

      <footer className="relative z-10 mx-auto mt-8 flex w-full max-w-2xl flex-col items-center justify-between gap-4 border-t border-white/15 pt-5 text-center sm:flex-row sm:text-left">
        <div className="grid justify-items-center gap-2 sm:justify-items-start">
          <p className="flex items-center gap-2 text-sm text-white/75">
            <Check size={15} className="text-rose-200" aria-hidden="true" />
            Без публикации ваших контактов
          </p>
          <p className="text-sm text-white/75">
            Неудобно заполнять?{" "}
            <a
              href={`tel:${phoneNumber}`}
              className="font-semibold whitespace-nowrap text-white underline decoration-rose-200/70 underline-offset-4 hover:decoration-rose-100"
            >
              Позвоните: +7 (977) 616-06-22
            </a>
          </p>
        </div>
        <Button
          asChild
          variant="outline"
          className="h-11 rounded-xl border-white/30 bg-white/10 px-4 text-white shadow-none hover:bg-white/20 hover:text-white focus-visible:ring-white"
        >
          <Link to="/workspace">
            <LockKeyhole data-icon="inline-start" size={16} />
            Вход для администратора
          </Link>
        </Button>
      </footer>
    </main>
  )
}
