import { fetchJson } from "@/lib/fetchJson"

export type AdminSession = {
  authenticated: true
  username: string
  role: "OWNER" | "EDITOR" | "FINANCE" | "VIEWER"
}

type LoginInput = {
  username: string
  password: string
}

const requireData = <T,>(value: T | null): T => {
  if (value === null) throw new Error("Сервер вернул пустой ответ.")
  return value
}

export const getAdminSession = async () =>
  requireData(await fetchJson<AdminSession>("/api/auth/session"))

export const loginAdmin = async (input: LoginInput) =>
  requireData(
    await fetchJson<AdminSession>("/api/auth/login", {
      method: "POST",
      body: input,
    }),
  )

export const logoutAdmin = () =>
  fetchJson<{ authenticated: false }>("/api/auth/logout", { method: "POST" })
