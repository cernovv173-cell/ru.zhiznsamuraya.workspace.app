import { fetchJson } from "@/lib/fetchJson"

export type HomepageAnnouncementAfterDeadline = "show-complete" | "hide"

export type PublicHomepageAnnouncement = {
  text: string
  targetAt: string
  completed: boolean
  hideAfterDeadline: boolean
}

export type PublicHomepageHolidayPresentation = {
  bannerText: string
  workScheduleText: string
  startsAt: string
  endsAt: string
}

export type HomepageAnnouncementSettings = {
  enabled: boolean
  text: string
  targetAt: string | null
  afterDeadline: HomepageAnnouncementAfterDeadline
}

export type HomepageAnnouncementSettingsResponse = {
  announcement: HomepageAnnouncementSettings
  updatedAt: string | null
}

export type HomepageAnnouncementInput = {
  enabled: boolean
  text: string
  targetLocal: string | null
  afterDeadline: HomepageAnnouncementAfterDeadline
}

export type HomepageHolidayFaqItem = {
  id: string
  question: string
  answer: string
}

export type HomepageHolidayPresentationSettings = {
  enabled: boolean
  portalEnabled: boolean
  bannerText: string
  workScheduleText: string
  faqItems: HomepageHolidayFaqItem[]
  startsAt: string | null
  endsAt: string | null
}

export type HomepageHolidayPresentationResponse = {
  holiday: HomepageHolidayPresentationSettings
  updatedAt: string | null
}

export type HomepageHolidayPresentationInput = {
  enabled: boolean
  portalEnabled: boolean
  bannerText: string
  workScheduleText: string
  faqItems: HomepageHolidayFaqItem[]
  startsLocal: string | null
  endsLocal: string | null
}

export const getPublicHomepageAnnouncement = () =>
  fetchJson<{
    announcement: PublicHomepageAnnouncement | null
    holiday: PublicHomepageHolidayPresentation | null
  }>("/api/public/homepage-announcement")

export const getHomepageAnnouncementSettings = () =>
  fetchJson<HomepageAnnouncementSettingsResponse>(
    "/api/workspace/homepage-announcement"
  )

export const saveHomepageAnnouncementSettings = (
  input: HomepageAnnouncementInput
) =>
  fetchJson<HomepageAnnouncementSettingsResponse>(
    "/api/workspace/homepage-announcement",
    { method: "PUT", body: input }
  )

export const getHomepageHolidayPresentationSettings = () =>
  fetchJson<HomepageHolidayPresentationResponse>(
    "/api/workspace/homepage-holiday-presentation"
  )

export const saveHomepageHolidayPresentationSettings = (
  input: HomepageHolidayPresentationInput
) =>
  fetchJson<HomepageHolidayPresentationResponse>(
    "/api/workspace/homepage-holiday-presentation",
    { method: "PUT", body: input }
  )
