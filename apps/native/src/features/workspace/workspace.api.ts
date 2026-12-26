import * as Crypto from "expo-crypto";
import type * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { Platform } from "react-native";

import type { ProjectTemplate, WorkspaceData, WorkspaceTask } from "@/features/workspace/types";
import { apiRequest, getApiBaseUrl } from "@/lib/api";
import { HttpError } from "@/lib/fetchJson";

export const getWorkspace = (token: string, signal?: AbortSignal) =>
  apiRequest<WorkspaceData>("/api/workspace", token, { signal });

export const getProjectTemplates = async (token: string, signal?: AbortSignal) => {
  const response = await apiRequest<{ templates: ProjectTemplate[] }>(
    "/api/workspace/templates",
    token,
    {
      signal,
    },
  );
  return response.templates;
};

export const updateProjectTask = (
  token: string,
  projectId: string,
  taskId: string,
  input: Partial<Pick<WorkspaceTask, "title" | "description" | "status" | "priority" | "dueAt">>,
) =>
  apiRequest<{ task: WorkspaceTask }>(
    `/api/workspace/projects/${projectId}/tasks/${taskId}`,
    token,
    { method: "PATCH", body: input },
  );

export const updateProjectCheck = (
  token: string,
  projectId: string,
  checkId: string,
  completed: boolean,
) =>
  apiRequest<{ check: { id: string; completed: boolean } }>(
    `/api/workspace/projects/${projectId}/checks/${checkId}`,
    token,
    { method: "PATCH", body: { completed } },
  );

export const updateProject = (
  token: string,
  projectId: string,
  input: Partial<
    Pick<
      WorkspaceData["projects"][number],
      "title" | "status" | "nextAction" | "nextActionAt" | "deadlineAt" | "notes"
    >
  >,
) =>
  apiRequest<{ project: Partial<WorkspaceData["projects"][number]> }>(
    `/api/workspace/projects/${projectId}`,
    token,
    { method: "PATCH", body: input },
  );

const allowedMimeTypes: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  pdf: "application/pdf",
  txt: "text/plain",
  md: "text/markdown",
  csv: "text/csv",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

export const uploadProjectFile = async (
  token: string,
  projectId: string,
  asset: DocumentPicker.DocumentPickerAsset,
) => {
  const extension = asset.name.split(".").at(-1)?.toLowerCase() ?? "";
  const contentType = allowedMimeTypes[extension];
  if (!contentType)
    throw new Error(
      "Этот тип файла нельзя прикрепить. Выберите PDF, изображение, текст, таблицу или документ Office.",
    );
  if (asset.size !== undefined && asset.size > 10 * 1024 * 1024) {
    throw new Error("Файл больше 10 МБ. Выберите файл поменьше.");
  }
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) throw new Error("Не настроен адрес сервера рабочей зоны.");
  const url = `${baseUrl}/api/workspace/projects/${projectId}/files`;
  const headers = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/octet-stream",
    "X-Project-File-Name": encodeURIComponent(asset.name),
    "X-Project-File-Content-Type": encodeURIComponent(contentType),
    "X-Project-File-Caption": "",
    "X-Project-File-Context-Type": "PROJECT",
    "X-Project-Upload-Id": Crypto.randomUUID(),
  };

  if (Platform.OS === "web") {
    if (!asset.file) throw new Error("Браузер не передал выбранный файл. Выберите его ещё раз.");
    const response = await fetch(url, { method: "POST", headers, body: asset.file });
    if (!response.ok) {
      const body: unknown = await response.json().catch(() => null);
      const message =
        body && typeof body === "object" && "message" in body && typeof body.message === "string"
          ? body.message
          : undefined;
      throw new HttpError(response, message);
    }
    return (await response.json()) as { file: WorkspaceData["projects"][number]["files"][number] };
  }

  const result = await FileSystem.uploadAsync(url, asset.uri, {
    httpMethod: "POST",
    uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
    headers,
  });
  if (result.status < 200 || result.status >= 300) {
    let message: string | undefined;
    try {
      const body: unknown = JSON.parse(result.body);
      if (body && typeof body === "object" && "message" in body && typeof body.message === "string")
        message = body.message;
    } catch {
      // Keep the generic status error if the API returned a non-JSON body.
    }
    throw new HttpError(new Response(null, { status: result.status }), message);
  }
  return JSON.parse(result.body) as { file: WorkspaceData["projects"][number]["files"][number] };
};
