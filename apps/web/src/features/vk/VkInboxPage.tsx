import { useQuery } from "@tanstack/react-query"
import { Megaphone, RefreshCw, ShieldCheck } from "lucide-react"
import { useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Bubble, BubbleContent } from "@/components/ui/bubble"
import {
  Message,
  MessageContent,
  MessageGroup,
  MessageHeader,
} from "@/components/ui/message"
import { VkPostComposer } from "@/features/vk/VkPostComposer"
import {
  getVkConversationMessages,
  getVkConversations,
  getVkInboxStatus,
  type VkConversation,
  type VkConversationMessage,
} from "@/features/vk/vk-inbox.api"
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/features/workspace/WorkspaceUI"
import { WorkspaceLayout } from "@/features/workspace/WorkspaceLayout"

const formatMessageDate = (seconds: number, withDate = true) => {
  if (!Number.isFinite(seconds) || seconds <= 0) return "Время неизвестно"
  return new Intl.DateTimeFormat(
    "ru-RU",
    withDate
      ? { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }
      : { hour: "2-digit", minute: "2-digit" }
  ).format(new Date(seconds * 1000))
}

const ConversationRow = ({
  conversation,
  selected,
  onSelect,
}: {
  conversation: VkConversation
  selected: boolean
  onSelect: () => void
}) => (
  <button
    type="button"
    aria-pressed={selected}
    onClick={onSelect}
    className={`w-full rounded-xl border p-3 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring ${selected ? "border-primary/50 bg-primary/8" : "border-border/70 bg-background/60 hover:bg-muted/60"}`}
  >
    <div className="flex items-start justify-between gap-3">
      <span className="min-w-0 truncate font-medium">
        {conversation.displayName}
      </span>
      {conversation.unreadCount > 0 && (
        <Badge variant="default" className="shrink-0">
          {conversation.unreadCount}
        </Badge>
      )}
    </div>
    <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">
      {conversation.lastMessage.text}
    </p>
    <p className="mt-2 text-[11px] text-muted-foreground">
      {formatMessageDate(conversation.lastMessage.date)}
    </p>
  </button>
)

const ThreadMessage = ({
  message,
  displayName,
}: {
  message: VkConversationMessage
  displayName: string
}) => (
  <Message align={message.isOutgoing ? "end" : "start"}>
    <MessageContent>
      <MessageHeader>
        {message.isOutgoing ? "Сообщество" : displayName}
        <span aria-hidden="true" className="mx-1.5">
          ·
        </span>
        {formatMessageDate(message.date, false)}
      </MessageHeader>
      <Bubble
        align={message.isOutgoing ? "end" : "start"}
        variant={message.isOutgoing ? "secondary" : "tinted"}
      >
        <BubbleContent>{message.text}</BubbleContent>
      </Bubble>
      {message.hasAttachment && (
        <p className="px-3 text-xs text-muted-foreground">
          В сообщении есть вложение; предпросмотр файлов здесь не загружается.
        </p>
      )}
    </MessageContent>
  </Message>
)

export const VkInboxPage = () => {
  const [tab, setTab] = useState<"inbox" | "posts">("inbox")
  const [selectedPeerId, setSelectedPeerId] = useState<number | null>(null)
  const statusQuery = useQuery({
    queryKey: ["vk", "status"],
    queryFn: getVkInboxStatus,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  })
  const conversationsQuery = useQuery({
    queryKey: ["vk", "conversations"],
    queryFn: getVkConversations,
    enabled: tab === "inbox" && statusQuery.data?.configured === true,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  })
  const conversations = conversationsQuery.data?.conversations ?? []
  const selectedConversation =
    conversations.find((item) => item.peerId === selectedPeerId) ??
    conversations[0] ??
    null
  const messagesQuery = useQuery({
    queryKey: ["vk", "messages", selectedConversation?.peerId],
    queryFn: () => getVkConversationMessages(selectedConversation!.peerId),
    enabled: tab === "inbox" && selectedConversation !== null,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  })

  const refresh = () => {
    void statusQuery.refetch()
    if (tab === "inbox" && statusQuery.data?.configured)
      void conversationsQuery.refetch()
    if (tab === "inbox" && selectedConversation) void messagesQuery.refetch()
  }

  const action = (
    <Button
      type="button"
      variant="outline"
      size="icon"
      aria-label="Обновить сообщения"
      onClick={refresh}
      disabled={
        statusQuery.isFetching ||
        conversationsQuery.isFetching ||
        messagesQuery.isFetching
      }
    >
      <RefreshCw
        size={16}
        aria-hidden="true"
        className={
          statusQuery.isFetching ||
          conversationsQuery.isFetching ||
          messagesQuery.isFetching
            ? "animate-spin"
            : ""
        }
      />
    </Button>
  )

  return (
    <WorkspaceLayout
      title="Сообщения VK"
      description="Входящие диалоги и подготовка публикаций для сообщества «Жизнь самурая»."
      action={tab === "inbox" ? action : undefined}
    >
      <Tabs
        value={tab}
        onValueChange={(value) => {
          if (value === "inbox" || value === "posts") setTab(value)
        }}
        className="min-w-0"
      >
        <TabsList className="grid h-auto w-full max-w-lg grid-cols-2 p-1">
          <TabsTrigger value="inbox" className="min-h-10">
            <ShieldCheck data-icon="inline-start" aria-hidden="true" />
            Входящие
          </TabsTrigger>
          <TabsTrigger value="posts" className="min-h-10">
            <Megaphone data-icon="inline-start" aria-hidden="true" />
            Публикации
          </TabsTrigger>
        </TabsList>
        <TabsContent value="inbox" className="mt-3 grid min-w-0 gap-4">
          <Card className="workspace-panel border-primary/15 bg-card/90">
            <CardContent className="flex items-start gap-3 p-4 sm:p-5">
              <span className="mt-0.5 rounded-lg bg-primary/10 p-2 text-primary">
                <ShieldCheck size={17} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="font-medium">Входящие — в режиме просмотра</p>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  Здесь можно просматривать диалоги и историю, но ответы
                  клиентам из этого раздела не отправляются. Для публикаций
                  используйте вкладку «Публикации»; отправка там требует
                  отдельного подтверждения. История сообщений не сохраняется в
                  базе сайта.
                </p>
              </div>
            </CardContent>
          </Card>

          {statusQuery.isPending && (
            <LoadingState label="Проверяем подключение VK…" />
          )}
          {statusQuery.isError && (
            <ErrorState
              onRetry={() => void statusQuery.refetch()}
              label="Не удалось проверить подключение VK."
            />
          )}
          {statusQuery.data && !statusQuery.data.configured && (
            <Card className="workspace-panel">
              <CardContent className="p-5">
                <h2 className="font-semibold">ВКонтакте ещё не подключён</h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  Для чтения входящих сообщений нужен ключ доступа сообщества и
                  его ID, сохранённые только в серверных настройках.
                </p>
              </CardContent>
            </Card>
          )}

          {statusQuery.data?.configured && conversationsQuery.isPending && (
            <LoadingState label="Загружаем список диалогов…" />
          )}
          {statusQuery.data?.configured && conversationsQuery.isError && (
            <ErrorState
              onRetry={() => void conversationsQuery.refetch()}
              label="Не удалось загрузить диалоги. Проверьте права ключа сообщества и попробуйте ещё раз."
            />
          )}
          {statusQuery.data?.configured && conversationsQuery.data && (
            <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(250px,0.36fr)_minmax(0,1fr)]">
              <Card className="workspace-panel min-w-0">
                <CardHeader className="border-b border-border/60">
                  <CardTitle className="flex items-center justify-between gap-3">
                    <span>Диалоги</span>
                    <Badge variant="outline">{conversations.length}</Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid max-h-[65vh] gap-2 overflow-y-auto p-3">
                  {conversations.length === 0 ? (
                    <EmptyState
                      title="Пока нет диалогов"
                      description="Когда кто-то напишет сообществу, переписка появится здесь."
                    />
                  ) : (
                    conversations.map((conversation) => (
                      <ConversationRow
                        key={conversation.peerId}
                        conversation={conversation}
                        selected={
                          conversation.peerId === selectedConversation?.peerId
                        }
                        onSelect={() => setSelectedPeerId(conversation.peerId)}
                      />
                    ))
                  )}
                </CardContent>
              </Card>

              <Card className="workspace-panel min-w-0">
                <CardHeader className="border-b border-border/60">
                  <CardTitle className="truncate">
                    {selectedConversation?.displayName ?? "Переписка"}
                  </CardTitle>
                </CardHeader>
                <CardContent className="min-h-60 p-4 sm:p-5">
                  {!selectedConversation ? (
                    <EmptyState
                      title="Выберите диалог"
                      description="Переписка откроется в этой части экрана."
                    />
                  ) : messagesQuery.isPending ? (
                    <LoadingState label="Загружаем историю диалога…" />
                  ) : messagesQuery.isError ? (
                    <ErrorState
                      onRetry={() => void messagesQuery.refetch()}
                      label="Не удалось загрузить историю этого диалога."
                    />
                  ) : messagesQuery.data?.messages.length ? (
                    <MessageGroup className="gap-4">
                      {messagesQuery.data.messages.map((message) => (
                        <ThreadMessage
                          key={`${message.id}-${message.date}`}
                          message={message}
                          displayName={selectedConversation.displayName}
                        />
                      ))}
                    </MessageGroup>
                  ) : (
                    <EmptyState
                      title="Сообщений нет"
                      description="В этом диалоге пока не удалось найти сообщения."
                    />
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </TabsContent>
        <TabsContent value="posts" className="mt-3 min-w-0">
          <VkPostComposer />
        </TabsContent>
      </Tabs>
    </WorkspaceLayout>
  )
}
