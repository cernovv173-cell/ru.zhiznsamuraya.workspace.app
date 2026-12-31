import { HttpError, fetchJson } from "@/lib/fetchJson"

export type PublicLeadInput = {
  name: string
  phone: string
  task: string
  servicePriceItemId: string | null
  brief: {
    pageCount: number
    featureCount: number
    integrationCount: number
    business: string
    materials: string
    requestedTimeline: string
  }
  consent: true
  website: string
  utmSource?: "vk" | "max"
}

export const submitPublicLead = async (input: PublicLeadInput) => {
  try {
    return await fetchJson<{ submitted: boolean }>("/api/public/leads", {
      method: "POST",
      body: input,
    })
  } catch (error) {
    if (error instanceof HttpError && error.status === 429) {
      throw new Error(
        "Сейчас слишком много отправок. Попробуйте позже или позвоните нам.",
        { cause: error }
      )
    }
    if (error instanceof HttpError && error.status >= 500) {
      throw new Error(
        "Сервис временно недоступен. Позвоните, пожалуйста, по указанному номеру.",
        { cause: error }
      )
    }
    if (error instanceof HttpError) {
      throw new Error(
        "Не удалось отправить заявку. Проверьте поля и попробуйте ещё раз.",
        { cause: error }
      )
    }
    throw new Error(
      "Не удалось связаться с сайтом. Позвоните, пожалуйста, по указанному номеру.",
      { cause: error }
    )
  }
}
