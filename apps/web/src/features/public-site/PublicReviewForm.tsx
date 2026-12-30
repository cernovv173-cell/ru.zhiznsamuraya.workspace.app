import { useState, type FormEvent } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTrigger,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import { submitPublicReview } from "@/features/public-site/public-reviews.api"

export const PublicReviewForm = () => {
  const [open, setOpen] = useState(false)
  const [displayName, setDisplayName] = useState("")
  const [reviewText, setReviewText] = useState("")
  const [publicationConsent, setPublicationConsent] = useState(false)
  const [website, setWebsite] = useState("")
  const [pending, setPending] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reset = () => {
    setDisplayName("")
    setReviewText("")
    setPublicationConsent(false)
    setWebsite("")
    setPending(false)
    setSubmitted(false)
    setError(null)
  }

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    if (!nextOpen && submitted) reset()
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    if (!publicationConsent) {
      setError("Чтобы отправить отзыв, подтвердите разрешение на публикацию.")
      return
    }

    setPending(true)
    try {
      const result = await submitPublicReview({
        displayName,
        reviewText,
        publicationConsent: true,
        website,
      })
      if (!result.submitted) throw new Error("Отправка не подтверждена.")
      setSubmitted(true)
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Не удалось отправить отзыв. Попробуйте ещё раз."
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button type="button" className="mt-6 h-12 rounded-xl px-6">
          Оставить отзыв
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl p-6 sm:max-w-xl">
        <DialogHeader className="pr-8">
          <DialogTitle className="text-xl">Оставить отзыв</DialogTitle>
          <DialogDescription>
            Отправленный отзыв останется скрытым, пока владелец не проверит его.
            Он появится на сайте только после проверки и с вашего разрешения.
          </DialogDescription>
        </DialogHeader>

        {submitted ? (
          <div
            className="grid justify-items-start gap-4 py-2"
            role="status"
            aria-live="polite"
          >
            <div className="grid gap-2">
              <h3 className="text-lg font-semibold">Спасибо за отзыв</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Отзыв отправлен на проверку и пока не виден посетителям. Если он
                будет одобрен, он появится на сайте под указанным именем.
              </p>
            </div>
            <Button type="button" onClick={() => handleOpenChange(false)}>
              Закрыть
            </Button>
          </div>
        ) : (
          <form className="grid gap-5" onSubmit={handleSubmit}>
            <Field>
              <FieldLabel htmlFor="public-review-name">
                Как вас подписать
              </FieldLabel>
              <Input
                id="public-review-name"
                name="displayName"
                autoComplete="name"
                maxLength={120}
                placeholder="Имя или название компании"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                required
              />
              <FieldDescription>
                Это имя будет показано рядом с отзывом, если вы разрешите его
                публикацию.
              </FieldDescription>
            </Field>

            <Field>
              <FieldLabel htmlFor="public-review-text">Ваш отзыв</FieldLabel>
              <Textarea
                id="public-review-text"
                name="reviewText"
                minLength={10}
                maxLength={2000}
                rows={6}
                placeholder="Расскажите о своём опыте работы над сайтом"
                value={reviewText}
                onChange={(event) => setReviewText(event.target.value)}
                required
              />
              <FieldDescription>От 10 до 2000 символов.</FieldDescription>
            </Field>

            <div className="sr-only" aria-hidden="true">
              <label htmlFor="public-review-website">Сайт</label>
              <input
                id="public-review-website"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(event) => setWebsite(event.target.value)}
              />
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-border/70 bg-muted/40 p-4">
              <Checkbox
                id="public-review-consent"
                checked={publicationConsent}
                onCheckedChange={(checked) =>
                  setPublicationConsent(checked === true)
                }
                aria-describedby="public-review-consent-description"
                aria-invalid={!publicationConsent && Boolean(error)}
              />
              <div className="grid gap-1">
                <FieldLabel
                  htmlFor="public-review-consent"
                  className="cursor-pointer leading-relaxed"
                >
                  Я подтверждаю, что это мой отзыв, и разрешаю опубликовать его
                  на сайте под указанным именем после проверки владельцем.
                </FieldLabel>
                <FieldDescription id="public-review-consent-description">
                  Поставьте отметку, чтобы отправить. Автоматической публикации
                  не будет. Подробнее — в{" "}
                  <a className="underline underline-offset-4" href="/privacy">
                    информации об обращениях и данных
                  </a>
                  .
                </FieldDescription>
              </div>
            </div>

            {error && (
              <p className="text-sm font-medium text-destructive" role="alert">
                {error}
              </p>
            )}

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                className="rounded-xl"
                onClick={() => handleOpenChange(false)}
                disabled={pending}
              >
                Отмена
              </Button>
              <Button type="submit" className="rounded-xl" disabled={pending}>
                {pending ? "Отправляем…" : "Отправить на проверку"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
