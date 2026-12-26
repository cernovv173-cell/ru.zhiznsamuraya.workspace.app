import Constants from "expo-constants";

import { HttpError, fetchJson } from "@/lib/fetchJson";

type ApiRequest = Omit<RequestInit, "body"> & { body?: unknown };

type ApiErrorBody = {
  error?: { code?: string; message?: string };
  message?: string;
};

const baseUrl = String(Constants.expoConfig?.extra?.apiBaseUrl ?? "").replace(/\/+$/u, "");

export const getApiBaseUrl = () => baseUrl;

export const apiRequest = async <T>(
  path: string,
  token?: string | null,
  init: ApiRequest = {},
): Promise<T> => {
  if (!baseUrl) throw new Error("Не настроен адрес сервера рабочей зоны.");
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const result = await fetchJson<T>(`${baseUrl}${path}`, { ...init, headers });
  if (result === null) return result as T;
  return result;
};

export const getApiErrorMessage = (error: unknown) => {
  if (error instanceof HttpError) return error.message || `Ошибка ${error.status}`;
  if (error instanceof Error) return error.message;
  return "Не удалось связаться с сервером. Проверьте интернет и повторите попытку.";
};

export const isUnauthorized = (error: unknown) =>
  error instanceof HttpError && (error.status === 401 || error.status === 403);

export const readApiError = (value: unknown) => {
  if (!value || typeof value !== "object") return undefined;
  const payload = value as ApiErrorBody;
  return payload.error?.message ?? payload.message;
};
