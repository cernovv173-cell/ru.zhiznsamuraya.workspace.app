import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Check, EyeOff, MessageSquareQuote, X } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { WorkspaceLayout } from "@/features/workspace/WorkspaceLayout"
import { getAdminSession } from "@/features/auth/auth.api"
import {
  getWorkspacePublicReviews,
  updateWorkspacePublicReview,
} from "@/features/workspace/public-reviews.api"

const statusLabels = {
  PENDING: "Ожидает проверки",
  PUBLISHED: "Опубликован с разрешения",
  REJECTED: "Не публикуется",
} as const

const formatDate = (value: string) =>
  new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value))

export const PublicReviewsPage = () => {
  const queryClient = useQueryClient()
  const sessionQuery = useQuery({
    queryKey: ["auth", "session"],
    queryFn: getAdminSession,
    staleTime: 60_000,
    retry: false,
  })
  const reviewsQuery = useQuery({
    queryKey: ["workspace", "public-reviews"],
    queryFn: getWorkspacePublicReviews,
    enabled: sessionQuery.data?.role === "OWNER",
    retry: false,
  })
  const statusMutation = useMutation({
    mutationFn: ({
      id,
      status,
    }: {
      id: string
      status: "PUBLISHED" | "REJECTED"
    }) => updateWorkspacePublicReview(id, status),
    onSuccess: async (_, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["workspace", "public-reviews"],
        }),
        ...(variables.status === "PUBLISHED"
          ? [queryClient.invalidateQueries({ queryKey: ["public-reviews"] })]
          : []),
      ])
      toast.success(
        variables.status === "PUBLISHED"
          ? "Отзыв опубликован после проверки."
          : "Отзыв скрыт с сайта."
      )
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось изменить отзыв."
      ),
  })
  const reviews = reviewsQuery.data?.items ?? []

  return (
    <WorkspaceLayout
      title="Отзывы"
      description="Проверяйте согласие автора и решайте, какие отзывы показывать на сайте."
    >
      <div className="grid gap-5">
        <Card className="border-border/70 bg-card/80">
          <CardContent className="flex items-start gap-3 p-5">
            <MessageSquareQuote
              className="mt-0.5 shrink-0 text-primary"
              aria-hidden="true"
              size={20}
            />
            <p className="text-sm leading-relaxed text-muted-foreground">
              Каждый новый отзыв сначала попадает сюда и остаётся скрытым.
              Публиковать можно только с отмеченным согласием автора; решение
              принимает владелец рабочей зоны.
            </p>
          </CardContent>
        </Card>

        {sessionQuery.isPending && (
          <p className="text-sm text-muted-foreground" role="status">
            Проверяем доступ…
          </p>
        )}
        {sessionQuery.data && sessionQuery.data.role !== "OWNER" && (
          <Card>
            <CardContent className="p-5 text-sm text-muted-foreground">
              Очередь отзывов доступна только владельцу рабочей зоны.
            </CardContent>
          </Card>
        )}
        {sessionQuery.isError && (
          <Card>
            <CardContent
              className="p-5 text-sm text-muted-foreground"
              role="alert"
            >
              Не удалось проверить права доступа. Обновите страницу и войдите
              снова.
            </CardContent>
          </Card>
        )}
        {sessionQuery.data?.role === "OWNER" && reviewsQuery.isPending && (
          <p className="text-sm text-muted-foreground" role="status">
            Загружаем очередь отзывов…
          </p>
        )}
        {sessionQuery.data?.role === "OWNER" && reviewsQuery.isError && (
          <Card>
            <CardContent
              className="p-5 text-sm text-muted-foreground"
              role="alert"
            >
              Не удалось загрузить очередь отзывов. Попробуйте обновить
              страницу.
            </CardContent>
          </Card>
        )}
        {sessionQuery.data?.role === "OWNER" &&
          !reviewsQuery.isPending &&
          !reviewsQuery.isError &&
          reviews.length === 0 && (
            <Card>
              <CardContent className="p-6 text-center text-sm text-muted-foreground">
                Пока нет отправленных отзывов. Новые появятся здесь и не будут
                опубликованы автоматически.
              </CardContent>
            </Card>
          )}

        {sessionQuery.data?.role === "OWNER" &&
          reviews.map((review) => (
            <Card className="border-border/70 bg-card/80" key={review.id}>
              <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="grid gap-2">
                  <CardTitle className="text-base">
                    {review.displayName}
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Получен {formatDate(review.createdAt)}
                  </p>
                </div>
                <Badge
                  variant={
                    review.status === "PUBLISHED" ? "default" : "secondary"
                  }
                >
                  {statusLabels[review.status]}
                </Badge>
              </CardHeader>
              <CardContent className="grid gap-4">
                <p className="leading-relaxed whitespace-pre-wrap">
                  {review.reviewText}
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {review.publicationConsent
                    ? `Автор разрешил публикацию${review.publicationConsentAt ? ` ${formatDate(review.publicationConsentAt)}` : ""}.`
                    : "Согласие на публикацию не зафиксировано — публиковать нельзя."}
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  {review.publicationConsent &&
                    review.status !== "PUBLISHED" && (
                      <Button
                        type="button"
                        className="rounded-xl"
                        onClick={() =>
                          statusMutation.mutate({
                            id: review.id,
                            status: "PUBLISHED",
                          })
                        }
                        disabled={statusMutation.isPending}
                      >
                        <Check data-icon="inline-start" />
                        Одобрить и опубликовать
                      </Button>
                    )}
                  {review.status !== "REJECTED" && (
                    <Button
                      type="button"
                      variant="outline"
                      className="rounded-xl"
                      onClick={() =>
                        statusMutation.mutate({
                          id: review.id,
                          status: "REJECTED",
                        })
                      }
                      disabled={statusMutation.isPending}
                    >
                      {review.status === "PUBLISHED" ? (
                        <EyeOff data-icon="inline-start" />
                      ) : (
                        <X data-icon="inline-start" />
                      )}
                      {review.status === "PUBLISHED"
                        ? "Снять с публикации"
                        : "Отклонить"}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
      </div>
    </WorkspaceLayout>
  )
}
