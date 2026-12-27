import { fetchJson } from "@/lib/fetchJson"

export type HomepageAnnouncementAfterDeadline = "show-complete" | "hide"

export type PublicHomepageAnnouncement = {
  text: string
  targetAt: string
  completed: boolean
  hideAfterDeadline: boolean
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

export const getPublicHomepageAnnouncement = () =>
  fetchJson<{ announcement: PublicHomepageAnnouncement | null }>(
    "/api/public/homepage-announcement"
  )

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
