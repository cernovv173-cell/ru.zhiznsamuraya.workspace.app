import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { toast } from "sonner"
import { Pencil, Phone, Plus, Trash2, UserRound, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { AnimatedNumber } from "@/features/workspace/AnimatedNumber"
import {
  createProjectContact,
  deleteProjectContact,
  updateProjectContact,
  type ProjectContactInput,
  type WorkspaceProjectContact,
} from "@/features/workspace/workspace.api"

type ContactDraft = ProjectContactInput

const emptyDraft = (): ContactDraft => ({ name: "", phone: "", question: "" })

const ContactForm = ({
  projectId,
  contactId,
  draft,
  setDraft,
  isPending,
  onCancel,
  onSubmit,
}: {
  projectId: string
  contactId: string | null
  draft: ContactDraft
  setDraft: (draft: ContactDraft) => void
  isPending: boolean
  onCancel: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}) => {
  const prefix = `project-contact-${projectId}-${contactId ?? "new"}`

  return (
    <form
      className="grid gap-3 rounded-xl border border-border/70 bg-muted p-3"
      onSubmit={onSubmit}
    >
      <FieldGroup className="grid gap-3 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor={`${prefix}-name`}>ФИО *</FieldLabel>
          <Input
            id={`${prefix}-name`}
            required
            maxLength={120}
            autoComplete="name"
            value={draft.name}
            onChange={(event) =>
              setDraft({ ...draft, name: event.target.value })
            }
            placeholder="Имя и фамилия"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${prefix}-phone`}>Телефон *</FieldLabel>
          <Input
            id={`${prefix}-phone`}
            required
            type="tel"
            maxLength={32}
            autoComplete="tel"
            value={draft.phone}
            onChange={(event) =>
              setDraft({ ...draft, phone: event.target.value })
            }
            placeholder="+7 900 000-00-00"
          />
        </Field>
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor={`${prefix}-question`}>
            Что нужно спросить
          </FieldLabel>
          <Textarea
            id={`${prefix}-question`}
            maxLength={2000}
            rows={2}
            value={draft.question}
            onChange={(event) =>
              setDraft({ ...draft, question: event.target.value })
            }
            placeholder="Например: уточнить сроки согласования макета"
          />
        </Field>
      </FieldGroup>
      <div className="flex flex-wrap gap-2">
        <Button className="h-9 rounded-lg" disabled={isPending}>
          {isPending
            ? "Сохраняем…"
            : contactId
              ? "Сохранить"
              : "Добавить контакт"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="h-9 rounded-lg"
          disabled={isPending}
          onClick={onCancel}
        >
          <X data-icon="inline-start" size={15} />
          Отмена
        </Button>
      </div>
    </form>
  )
}

export const ProjectContacts = ({
  projectId,
  contacts,
}: {
  projectId: string
  contacts: WorkspaceProjectContact[]
}) => {
  const queryClient = useQueryClient()
  const [adding, setAdding] = useState(false)
  const [editingContactId, setEditingContactId] = useState<string | null>(null)
  const [draft, setDraft] = useState<ContactDraft>(emptyDraft)
  const [contactToDelete, setContactToDelete] =
    useState<WorkspaceProjectContact | null>(null)

  const resetForm = () => {
    setAdding(false)
    setEditingContactId(null)
    setDraft(emptyDraft())
  }

  const saveMutation = useMutation({
    mutationFn: ({
      contactId,
      input,
    }: {
      contactId: string | null
      input: ContactDraft
    }) =>
      contactId
        ? updateProjectContact(projectId, contactId, input)
        : createProjectContact(projectId, input),
    onSuccess: async (_result, variables) => {
      await queryClient.invalidateQueries({ queryKey: ["workspace"] })
      resetForm()
      toast.success(
        variables.contactId
          ? "Контакт обновлён."
          : "Контакт добавлен к проекту."
      )
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось сохранить контакт."
      ),
  })

  const deleteMutation = useMutation({
    mutationFn: (contactId: string) =>
      deleteProjectContact(projectId, contactId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["workspace"] })
      setContactToDelete(null)
      toast.success("Контакт удалён из проекта.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось удалить контакт."
      ),
  })

  const startAdding = () => {
    setEditingContactId(null)
    setDraft(emptyDraft())
    setAdding(true)
  }

  const startEditing = (contact: WorkspaceProjectContact) => {
    setAdding(false)
    setEditingContactId(contact.id)
    setDraft({
      name: contact.name,
      phone: contact.phone,
      question: contact.question,
    })
  }

  const submit = (
    event: FormEvent<HTMLFormElement>,
    contactId: string | null
  ) => {
    event.preventDefault()
    const input = {
      name: draft.name.trim(),
      phone: draft.phone.trim(),
      question: draft.question.trim(),
    }
    if (!input.name || !input.phone) {
      toast.error("Укажите ФИО и телефон для связи.")
      return
    }
    saveMutation.mutate({ contactId, input })
  }

  return (
    <section
      className="mt-4 grid gap-3 rounded-xl border border-border/70 bg-muted p-3"
      aria-labelledby={`project-contacts-title-${projectId}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3
            id={`project-contacts-title-${projectId}`}
            className="text-sm font-semibold"
          >
            Контакты для связи
            <span className="ml-2 font-normal text-muted-foreground">
              <AnimatedNumber value={contacts.length} />
            </span>
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Кому позвонить и что уточнить по этому проекту
          </p>
        </div>
        {!adding && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-lg"
            onClick={startAdding}
            disabled={saveMutation.isPending}
          >
            <Plus data-icon="inline-start" size={15} />
            Добавить
          </Button>
        )}
      </div>

      {contacts.length === 0 && !adding && (
        <p className="rounded-lg bg-muted/35 px-3 py-2.5 text-sm text-muted-foreground">
          Пока нет дополнительных контактов. Добавьте человека, с которым нужно
          связаться по проекту.
        </p>
      )}

      {contacts.length > 0 && (
        <ul className="grid gap-2">
          {contacts.map((contact) => (
            <li
              key={contact.id}
              className="rounded-xl border border-border/70 bg-muted/20 p-3"
            >
              {editingContactId === contact.id ? (
                <ContactForm
                  projectId={projectId}
                  contactId={contact.id}
                  draft={draft}
                  setDraft={setDraft}
                  isPending={saveMutation.isPending}
                  onCancel={resetForm}
                  onSubmit={(event) => submit(event, contact.id)}
                />
              ) : (
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-semibold">
                      <UserRound
                        size={15}
                        className="shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                      {contact.name}
                    </p>
                    <a
                      className="mt-1 inline-flex items-center gap-2 text-sm text-primary hover:underline"
                      href={`tel:${contact.phone.replace(/[^\d+]/gu, "")}`}
                    >
                      <Phone size={14} aria-hidden="true" />
                      {contact.phone}
                    </a>
                    {contact.question && (
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        <span className="font-medium text-foreground">
                          Спросить:
                        </span>{" "}
                        {contact.question}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="rounded-lg"
                      aria-label={`Изменить контакт ${contact.name}`}
                      onClick={() => startEditing(contact)}
                      disabled={
                        saveMutation.isPending || deleteMutation.isPending
                      }
                    >
                      <Pencil size={15} />
                      <span className="sr-only sm:not-sr-only sm:ml-1">
                        Изменить
                      </span>
                    </Button>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      className="rounded-lg text-muted-foreground hover:text-destructive"
                      aria-label={`Удалить контакт ${contact.name}`}
                      onClick={() => setContactToDelete(contact)}
                      disabled={
                        saveMutation.isPending || deleteMutation.isPending
                      }
                    >
                      <Trash2 size={15} />
                    </Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {adding && (
        <ContactForm
          projectId={projectId}
          contactId={null}
          draft={draft}
          setDraft={setDraft}
          isPending={saveMutation.isPending}
          onCancel={resetForm}
          onSubmit={(event) => submit(event, null)}
        />
      )}

      <AlertDialog
        open={Boolean(contactToDelete)}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) setContactToDelete(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Удалить контакт из проекта?</AlertDialogTitle>
            <AlertDialogDescription>
              Контакт {contactToDelete?.name} будет удалён только из этой
              карточки проекта. Это действие нельзя отменить.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              Отмена
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={(event) => {
                event.preventDefault()
                if (contactToDelete) {
                  deleteMutation.mutate(contactToDelete.id)
                }
              }}
            >
              {deleteMutation.isPending ? "Удаляем…" : "Удалить"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}
