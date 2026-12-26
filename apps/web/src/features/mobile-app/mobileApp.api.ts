import { queryOptions } from "@tanstack/react-query"

import { fetchJson } from "@/lib/fetchJson"

export type AndroidRelease = {
  version: string
  buildNumber: number
  packageName: string
  fileName: string
  sizeBytes: number
  sha256: string
  minAndroidVersion: string
  builtAt: string
}

export const ANDROID_DOWNLOAD_URL = "/api/workspace/mobile-app/android/download"

export const androidReleaseQuery = queryOptions({
  queryKey: ["mobile-app", "android"],
  queryFn: async ({ signal }) => {
    const payload = await fetchJson<{ release: AndroidRelease | null }>(
      "/api/workspace/mobile-app/android",
      { signal }
    )
    return payload?.release ?? null
  },
})

export const formatMegabytes = (bytes: number) =>
  `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 }).format(bytes / 1024 / 1024)} МБ`
