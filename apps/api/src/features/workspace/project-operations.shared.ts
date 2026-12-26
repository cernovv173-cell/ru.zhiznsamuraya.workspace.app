import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";

export const getProjectOperationsDatabase = (database?: DatabaseClient) => {
  if (!database) {
    throw new HttpError(
      503,
      "DATABASE_NOT_CONFIGURED",
      "Хранилище рабочей зоны ещё не подключено.",
    );
  }
  return database;
};

export const requireProject = async (
  database: DatabaseClient,
  projectId: string,
): Promise<void> => {
  const project = await database.workspaceProject.findUnique({
    where: { id: projectId },
    select: { id: true },
  });
  if (!project) {
    throw new HttpError(404, "PROJECT_NOT_FOUND", "Проект не найден.");
  }
};

export const requireProjectRecord = async (
  exists: Promise<unknown>,
  code: string,
  message: string,
): Promise<void> => {
  if (!(await exists)) throw new HttpError(404, code, message);
};

export const serializeOptionalKopecks = <T extends object, K extends keyof T>(
  record: T,
  key: K,
): Omit<T, K> & Record<K, string | null> =>
  ({
    ...record,
    [key]: record[key] === null ? null : String(record[key]),
  }) as Omit<T, K> & Record<K, string | null>;
