import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as DocumentPicker from "expo-document-picker";
import { useLocalSearchParams } from "expo-router";
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  Check,
  Circle,
  Clock3,
  FileText,
  ListChecks,
  Plus,
  Wallet,
} from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { useAuth } from "@/features/auth/useAuth";
import { AppFrame } from "@/features/navigation/AppFrame";
import { AnimatedMoney, AnimatedNumber } from "@/features/workspace/AnimatedNumber";
import { ErrorState, LoadingState } from "@/features/workspace/WorkspaceStates";
import type { WorkspaceTask } from "@/features/workspace/types";
import { useWorkspace, workspaceQueryKey } from "@/features/workspace/useWorkspace";
import {
  updateProjectCheck,
  updateProjectTask,
  uploadProjectFile,
} from "@/features/workspace/workspace.api";
import { getApiErrorMessage } from "@/lib/api";
import { formatCount, formatDate, formatDateLong, getProjectBalanceKopecks } from "@/lib/format";
import { theme } from "@/lib/theme";

type Props = { projectId: string };

const taskStatusLabel: Record<WorkspaceTask["status"], string> = {
  TODO: "К выполнению",
  IN_PROGRESS: "В работе",
  WAITING_CLIENT: "Ждём клиента",
  DONE: "Готово",
};

const ProjectDetailPage = () => {
  const { projectId } = useLocalSearchParams<Props>();
  const workspace = useWorkspace();
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const project = workspace.data?.projects.find((item) => item.id === projectId);
  const taskMutation = useMutation({
    mutationFn: ({ taskId, status }: { taskId: string; status: WorkspaceTask["status"] }) => {
      if (!token || !projectId) throw new Error("Войдите в аккаунт ещё раз.");
      return updateProjectTask(token, projectId, taskId, { status });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: workspaceQueryKey }),
  });
  const checkMutation = useMutation({
    mutationFn: ({ checkId, completed }: { checkId: string; completed: boolean }) => {
      if (!token || !projectId) throw new Error("Войдите в аккаунт ещё раз.");
      return updateProjectCheck(token, projectId, checkId, completed);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: workspaceQueryKey }),
  });

  if (workspace.isLoading)
    return (
      <AppFrame title="Проект" activeTab="projects" back>
        <LoadingState />
      </AppFrame>
    );
  if (workspace.isError)
    return (
      <AppFrame title="Проект" activeTab="projects" back>
        <ErrorState error={workspace.error} retry={() => void workspace.refetch()} />
      </AppFrame>
    );
  if (!project)
    return (
      <AppFrame title="Проект не найден" activeTab="projects" back>
        <View className="rounded-2xl border border-[#ded7ca] bg-[#fffcf6] p-5">
          <Text className="text-base font-semibold text-[#2d3339]">Проект недоступен</Text>
          <Text className="mt-1 text-sm leading-5 text-[#686d70]">
            Обновите список или откройте другой проект.
          </Text>
        </View>
      </AppFrame>
    );

  const completedTasks = project.tasks.filter((task) => task.status === "DONE").length;
  const completedChecks = project.checks.filter((check) => check.completed).length;
  const received = project.payments.reduce((sum, item) => sum + BigInt(item.amountKopecks), 0n);
  const expenses = project.expenses.reduce((sum, item) => sum + BigInt(item.amountKopecks), 0n);
  const minutes = project.workLogs.reduce((sum, item) => sum + item.durationMinutes, 0);
  const statusText =
    project.status === "COMPLETED"
      ? "Завершён"
      : project.status === "REVISION"
        ? "На доработке"
        : "В работе";
  const pickAndUploadFile = async () => {
    setUploadError(null);
    try {
      const selected = await DocumentPicker.getDocumentAsync({
        type: [
          "image/*",
          "application/pdf",
          "text/plain",
          "text/markdown",
          "text/csv",
          "application/msword",
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "application/vnd.ms-excel",
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "application/vnd.ms-powerpoint",
          "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        ],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (selected.canceled) return;
      const asset = selected.assets[0];
      if (!asset || !token) throw new Error("Не удалось прочитать выбранный файл.");
      setUploading(true);
      await uploadProjectFile(token, project.id, asset);
      await queryClient.invalidateQueries({ queryKey: workspaceQueryKey });
    } catch (error) {
      setUploadError(getApiErrorMessage(error));
    } finally {
      setUploading(false);
    }
  };

  return (
    <AppFrame title={project.title} subtitle={project.clientName} activeTab="projects" back>
      <View className="overflow-hidden rounded-2xl bg-[#202d37] p-5">
        <View className="absolute -right-6 -top-10 h-36 w-36 rounded-full border border-white/10" />
        <View className="flex-row items-start justify-between gap-3">
          <View className="min-w-0 flex-1">
            <Text className="text-[10px] font-bold tracking-[1.7px] text-[#b88a4b]">
              КАРТОЧКА ПРОЕКТА
            </Text>
            <Text className="mt-2 text-2xl font-semibold leading-8 text-[#fffaf2]">
              {project.title}
            </Text>
            <Text className="mt-1 text-sm text-[#d3d7d8]">{project.clientName}</Text>
          </View>
          <View
            className={`rounded-full px-2.5 py-1 ${project.status === "COMPLETED" ? "bg-[#354b41]" : "bg-[#5a3937]"}`}
          >
            <Text className="text-[10px] font-semibold text-[#fffaf2]">{statusText}</Text>
          </View>
        </View>
        <View className="mt-4 flex-row items-center gap-2 rounded-xl bg-white/10 px-3 py-2.5">
          <CalendarDays size={16} color="#b88a4b" />
          <Text className="text-sm text-[#fffaf2]">Срок: {formatDateLong(project.deadlineAt)}</Text>
        </View>
        {project.nextAction ? (
          <View className="mt-3 rounded-xl bg-[#fffaf2] p-3">
            <Text className="text-[10px] font-bold tracking-wide text-[#a84235]">
              СЛЕДУЮЩИЙ ШАГ · {formatDate(project.nextActionAt)}
            </Text>
            <Text className="mt-1 text-sm font-medium leading-5 text-[#2d3339]">
              {project.nextAction}
            </Text>
          </View>
        ) : null}
      </View>

      <View className="flex-row gap-3">
        <View className="min-h-[120px] flex-1 rounded-2xl border border-[#ded7ca] bg-[#fffcf6] p-4">
          <Text className="text-[10px] font-bold tracking-[1px] text-[#79766f]">ПОЛУЧЕНО</Text>
          <AnimatedMoney className="mt-3 text-xl font-bold text-[#4d6857]" kopecks={received} />
          <View className="mt-2 flex-row items-center gap-1">
            <ArrowDownLeft size={13} color={theme.colors.success} />
            <Text className="text-xs text-[#686d70]">платежи</Text>
          </View>
        </View>
        <View className="min-h-[120px] flex-1 rounded-2xl border border-[#ded7ca] bg-[#fffcf6] p-4">
          <Text className="text-[10px] font-bold tracking-[1px] text-[#79766f]">РАСХОДЫ</Text>
          <AnimatedMoney className="mt-3 text-xl font-bold text-[#a84235]" kopecks={expenses} />
          <View className="mt-2 flex-row items-center gap-1">
            <ArrowUpRight size={13} color={theme.colors.primary} />
            <Text className="text-xs text-[#686d70]">по проекту</Text>
          </View>
        </View>
      </View>
      <View className="flex-row gap-3">
        <View className="flex-1 rounded-2xl border border-[#ded7ca] bg-[#fffcf6] p-4">
          <Text className="text-[10px] font-bold tracking-[1px] text-[#79766f]">ОСТАТОК</Text>
          <AnimatedMoney
            className={`mt-2 text-lg font-bold ${getProjectBalanceKopecks(project) < 0n ? "text-[#a84235]" : "text-[#4d6857]"}`}
            kopecks={getProjectBalanceKopecks(project)}
          />
        </View>
        <View className="flex-1 rounded-2xl border border-[#ded7ca] bg-[#fffcf6] p-4">
          <Text className="text-[10px] font-bold tracking-[1px] text-[#79766f]">
            УЧТЕНО ВРЕМЕНИ
          </Text>
          <Text className="mt-2 text-lg font-bold text-[#2d3339]">
            <AnimatedNumber value={Math.floor(minutes / 60)} /> ч{" "}
            <AnimatedNumber value={minutes % 60} /> мин
          </Text>
        </View>
      </View>

      <View className="rounded-2xl border border-[#ded7ca] bg-[#fffcf6] p-4">
        <View className="flex-row items-center justify-between gap-3">
          <View className="flex-row items-center gap-2">
            <ListChecks size={19} color={theme.colors.primary} />
            <Text className="text-lg font-semibold text-[#222a31]">Задачи</Text>
          </View>
          <Text className="text-xs font-semibold text-[#686d70]">
            <AnimatedNumber value={completedTasks} /> /{" "}
            <AnimatedNumber value={project.tasks.length} />
          </Text>
        </View>
        {project.tasks.length ? (
          <View className="mt-2">
            {project.tasks.map((task) => {
              const done = task.status === "DONE";
              return (
                <Pressable
                  key={task.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${done ? "Вернуть задачу" : "Завершить задачу"}: ${task.title}`}
                  disabled={taskMutation.isPending}
                  onPress={() =>
                    taskMutation.mutate({ taskId: task.id, status: done ? "TODO" : "DONE" })
                  }
                  className="flex-row items-start gap-3 border-t border-[#ebe7dc] py-3"
                >
                  <View
                    className={`mt-0.5 h-5 w-5 items-center justify-center rounded-full border ${done ? "border-[#4d6857] bg-[#4d6857]" : "border-[#c9c2b5] bg-transparent"}`}
                  >
                    {done ? (
                      <Check size={13} color="#fffaf2" />
                    ) : (
                      <Circle size={8} color="#c9c2b5" />
                    )}
                  </View>
                  <View className="min-w-0 flex-1">
                    <Text
                      className={`text-sm font-medium leading-5 ${done ? "text-[#77736d] line-through" : "text-[#2d3339]"}`}
                    >
                      {task.title}
                    </Text>
                    <View className="mt-1 flex-row flex-wrap items-center gap-x-2 gap-y-1">
                      <Text className="text-xs text-[#686d70]">{taskStatusLabel[task.status]}</Text>
                      {task.dueAt ? (
                        <Text className="text-xs text-[#89847a]">· {formatDate(task.dueAt)}</Text>
                      ) : null}
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <Text className="mt-3 text-sm text-[#686d70]">В этом проекте пока нет задач.</Text>
        )}
        {taskMutation.isError ? (
          <View className="mt-2 flex-row items-center gap-2">
            <AlertCircle size={15} color={theme.colors.error} />
            <Text className="flex-1 text-xs text-[#8e322b]">
              {taskMutation.error.message || "Не удалось сохранить задачу."}
            </Text>
          </View>
        ) : null}
      </View>

      <View className="rounded-2xl border border-[#ded7ca] bg-[#fffcf6] p-4">
        <View className="flex-row items-center justify-between gap-3">
          <View className="flex-row items-center gap-2">
            <Check size={18} color={theme.colors.success} />
            <Text className="text-lg font-semibold text-[#222a31]">Перед сдачей</Text>
          </View>
          <Text className="text-xs font-semibold text-[#686d70]">
            <AnimatedNumber value={completedChecks} /> /{" "}
            <AnimatedNumber value={project.checks.length} />
          </Text>
        </View>
        <View className="mt-3 h-2 overflow-hidden rounded-full bg-[#ebe7dc]">
          <View
            className="h-full rounded-full bg-[#4d6857]"
            style={{
              width: `${project.checks.length ? Math.round((completedChecks / project.checks.length) * 100) : 0}%`,
            }}
          />
        </View>
        {project.checks.map((check) => (
          <Pressable
            key={check.id}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: check.completed }}
            disabled={checkMutation.isPending}
            onPress={() => checkMutation.mutate({ checkId: check.id, completed: !check.completed })}
            className="flex-row items-start gap-3 border-t border-[#ebe7dc] py-3"
          >
            <View
              className={`mt-0.5 h-5 w-5 items-center justify-center rounded-md border ${check.completed ? "border-[#4d6857] bg-[#4d6857]" : "border-[#c9c2b5] bg-white"}`}
            >
              {check.completed ? <Check size={13} color="#fffaf2" /> : null}
            </View>
            <Text
              className={`flex-1 text-sm leading-5 ${check.completed ? "text-[#77736d] line-through" : "text-[#2d3339]"}`}
            >
              {check.title}
            </Text>
          </Pressable>
        ))}
        {checkMutation.isError ? (
          <View className="mt-2 flex-row items-center gap-2">
            <AlertCircle size={15} color={theme.colors.error} />
            <Text className="flex-1 text-xs text-[#8e322b]">
              {checkMutation.error.message || "Не удалось сохранить проверку."}
            </Text>
          </View>
        ) : null}
      </View>

      <View className="rounded-2xl border border-[#ded7ca] bg-[#fffcf6] p-4">
        <View className="flex-row items-center gap-2">
          <Wallet size={18} color={theme.colors.primary} />
          <Text className="text-lg font-semibold text-[#222a31]">Работа по проекту</Text>
        </View>
        <View className="mt-2 flex-row justify-between border-t border-[#ebe7dc] py-3">
          <Text className="text-sm text-[#686d70]">Платежей</Text>
          <Text className="text-sm font-semibold text-[#2d3339]">
            <AnimatedNumber value={project.payments.length} />
          </Text>
        </View>
        <View className="flex-row justify-between border-t border-[#ebe7dc] py-3">
          <Text className="text-sm text-[#686d70]">Расходов</Text>
          <Text className="text-sm font-semibold text-[#2d3339]">
            <AnimatedNumber value={project.expenses.length} />
          </Text>
        </View>
        <View className="flex-row justify-between border-t border-[#ebe7dc] py-3">
          <Text className="text-sm text-[#686d70]">Согласования</Text>
          <Text className="text-sm font-semibold text-[#2d3339]">
            <AnimatedNumber value={project.approvals.length} />
          </Text>
        </View>
        <View className="flex-row justify-between border-t border-[#ebe7dc] py-3">
          <Text className="text-sm text-[#686d70]">Материалы от клиента</Text>
          <Text className="text-sm font-semibold text-[#2d3339]">
            <AnimatedNumber value={project.materials.length} />
          </Text>
        </View>
        <View className="flex-row justify-between border-t border-[#ebe7dc] py-3">
          <Text className="text-sm text-[#686d70]">Продления</Text>
          <Text className="text-sm font-semibold text-[#2d3339]">
            <AnimatedNumber value={project.renewals.length} />
          </Text>
        </View>
        <View className="flex-row items-center justify-between border-t border-[#ebe7dc] py-3">
          <View className="flex-row items-center gap-2">
            <FileText size={15} color={theme.colors.primary} />
            <Text className="text-sm text-[#686d70]">Файлы</Text>
          </View>
          <Text className="text-sm font-semibold text-[#2d3339]">
            <AnimatedNumber value={project.files.length} />
          </Text>
        </View>
        {project.notes ? (
          <View className="border-t border-[#ebe7dc] pt-3">
            <Text className="text-[10px] font-bold tracking-wide text-[#79766f]">ЗАМЕТКИ</Text>
            <Text className="mt-1 text-sm leading-6 text-[#5d6367]">{project.notes}</Text>
          </View>
        ) : null}
      </View>

      <View className="rounded-2xl border border-[#ded7ca] bg-[#fffcf6] p-4">
        <View className="flex-row items-center justify-between gap-3">
          <View className="flex-row items-center gap-2">
            <FileText size={18} color={theme.colors.primary} />
            <Text className="text-lg font-semibold text-[#222a31]">Файлы проекта</Text>
          </View>
          <Text className="text-xs font-semibold text-[#686d70]">
            <AnimatedNumber value={project.files.length} /> файлов
          </Text>
        </View>
        <Text className="mt-1 text-sm leading-5 text-[#686d70]">
          Логотипы, тексты и документы будут доступны и в рабочей зоне сайта.
        </Text>
        {project.files.length ? (
          <View className="mt-2">
            {project.files.map((file) => (
              <View
                key={file.id}
                className="flex-row items-center gap-3 border-t border-[#ebe7dc] py-3"
              >
                <View className="h-9 w-9 items-center justify-center rounded-lg bg-[#eee7d8]">
                  <FileText size={16} color={theme.colors.warning} />
                </View>
                <View className="min-w-0 flex-1">
                  <Text numberOfLines={1} className="text-sm font-medium text-[#2d3339]">
                    {file.fileName}
                  </Text>
                  <Text className="mt-0.5 text-xs text-[#686d70]">
                    {file.contextTitle || "Файл проекта"} · {formatCount(Number(file.sizeBytes))}{" "}
                    байт
                  </Text>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <Text className="mt-3 text-sm text-[#686d70]">Файлов пока нет.</Text>
        )}
        <Button
          className="mt-3 h-11 rounded-xl bg-[#a84235]"
          disabled={uploading}
          onPress={() => void pickAndUploadFile()}
        >
          {uploading ? (
            <ActivityIndicator size="small" color={theme.colors.onPrimary} />
          ) : (
            <Plus size={17} color={theme.colors.onPrimary} />
          )}
          <Text className="ml-2 font-semibold text-[#fffaf2]">
            {uploading ? "Загружаем…" : "Прикрепить файл"}
          </Text>
        </Button>
        {uploadError ? (
          <Text className="mt-2 text-xs leading-5 text-[#8e322b]">{uploadError}</Text>
        ) : null}
      </View>
      <View className="flex-row items-center justify-center gap-2 py-1">
        <Clock3 size={13} color="#77736d" />
        <Text className="text-xs text-[#77736d]">
          Статус задач, проверки и вложения синхронизируются с сервером
        </Text>
      </View>
    </AppFrame>
  );
};

export default ProjectDetailPage;
