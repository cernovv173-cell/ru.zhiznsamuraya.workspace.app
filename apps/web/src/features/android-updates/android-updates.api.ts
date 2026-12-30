import { fetchJson, HttpError } from "@/lib/fetchJson"

export type AndroidRelease = {
  versionCode: number
  versionName: string
  packageName: string
  releaseNotes: string
  active: boolean
  ready: boolean
  sizeBytes: number | null
  sha256: string | null
  createdAt: string
  uploadedAt: string | null
  updatedAt: string
  downloadUrl: string | null
}

export type AndroidReleaseList = {
  packageName: string
  releases: AndroidRelease[]
}

export type AndroidReleaseInput = {
  versionCode: number
  versionName: string
  releaseNotes: string
}

const requireData = <T>(value: T | null): T => {
  if (value === null) throw new Error("Сервер вернул пустой ответ.")
  return value
}

export const getAndroidReleases = async () =>
  requireData(
    await fetchJson<AndroidReleaseList>("/api/workspace/android-updates")
  )

export const createAndroidRelease = async (input: AndroidReleaseInput) =>
  requireData(
    await fetchJson<{ release: AndroidRelease }>(
      "/api/workspace/android-updates",
      {
        method: "POST",
        body: input,
      }
    )
  )

export const setAndroidReleaseActive = async (
  versionCode: number,
  active: boolean
) =>
  requireData(
    await fetchJson<{ release: AndroidRelease }>(
      `/api/workspace/android-updates/${versionCode}`,
      { method: "PATCH", body: { active } }
    )
  )

export const uploadAndroidApk = async (versionCode: number, file: File) => {
  const response = await fetch(
    `/api/workspace/android-updates/${versionCode}/apk`,
    {
      method: "PUT",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/octet-stream",
      },
      body: file,
    }
  )
  const result: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const payload =
      typeof result === "object" && result !== null
        ? (result as Record<string, unknown>)
        : null
    const nestedError =
      payload &&
      "error" in payload &&
      payload.error &&
      typeof payload.error === "object"
        ? (payload.error as Record<string, unknown>)
        : null
    const message =
      payload && "message" in payload && typeof payload.message === "string"
        ? payload.message
        : nestedError &&
            "message" in nestedError &&
            typeof nestedError.message === "string"
          ? nestedError.message
          : undefined
    throw new HttpError(response, message)
  }
  if (typeof result !== "object" || result === null || !("release" in result)) {
    throw new Error("Сервер не подтвердил загрузку APK.")
  }
  return result as { release: AndroidRelease }
}
