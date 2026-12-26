import { useQuery } from "@tanstack/react-query";
import { BookOpenText, CircleCheck, ListChecks } from "lucide-react-native";
import { View } from "react-native";

import { Text } from "@/components/ui/text";
import { useAuth } from "@/features/auth/useAuth";
import { AppFrame } from "@/features/navigation/AppFrame";
import { AnimatedNumber } from "@/features/workspace/AnimatedNumber";
import { ErrorState, LoadingState } from "@/features/workspace/WorkspaceStates";
import { getProjectTemplates } from "@/features/workspace/workspace.api";
import { theme } from "@/lib/theme";

const TemplatesPage = () => {
  const { token } = useAuth();
  const templates = useQuery({
    queryKey: ["project-templates"],
    queryFn: ({ signal }) => {
      if (!token) throw new Error("Сессия завершилась. Войдите снова.");
      return getProjectTemplates(token, signal);
    },
    enabled: Boolean(token),
    staleTime: 60_000,
  });

  return (
    <AppFrame title="Шаблоны" subtitle="Быстрый старт для типовых сайтов" activeTab="templates">
      <View className="rounded-2xl bg-[#262644] p-5">
        <BookOpenText size={23} color="#d09bb1" />
        <Text className="mt-3 text-xl font-semibold text-[#fff8fc]">
          Не начинайте с пустого листа
        </Text>
        <Text className="mt-2 text-sm leading-6 text-[#d8d5e4]">
          В шаблонах собраны примерные задачи и проверка перед сдачей. Данные приходят с сервера и
          совпадают с рабочей зоной сайта.
        </Text>
      </View>
      {templates.isLoading ? <LoadingState label="Загружаем шаблоны…" /> : null}
      {templates.isError ? (
        <ErrorState error={templates.error} retry={() => void templates.refetch()} />
      ) : null}
      {templates.data?.length
        ? templates.data.map((template) => (
            <View
              key={template.id}
              className="rounded-2xl border border-[#e7d8e5] bg-[#fff9fc] p-4 shadow-sm"
            >
              <View className="flex-row items-start gap-3">
                <View className="h-10 w-10 items-center justify-center rounded-xl bg-[#f3e4ee]">
                  <ListChecks size={19} color={theme.colors.warning} />
                </View>
                <View className="min-w-0 flex-1">
                  <Text className="text-base font-semibold text-[#2b263d]">{template.title}</Text>
                  <Text className="mt-1 text-sm leading-5 text-[#756c7c]">
                    {template.description}
                  </Text>
                </View>
              </View>
              <View className="mt-4 flex-row gap-2">
                <View className="flex-1 rounded-xl bg-[#f4e6f1] p-3">
                  <Text className="text-[10px] font-bold tracking-wide text-[#a47891]">ЗАДАЧИ</Text>
                  <Text className="mt-1 text-lg font-bold text-[#38324a]">
                    <AnimatedNumber value={template.taskTitles.length} />
                  </Text>
                </View>
                <View className="flex-1 rounded-xl bg-[#e5ebe5] p-3">
                  <Text className="text-[10px] font-bold tracking-wide text-[#4d6857]">
                    ПРОВЕРКИ
                  </Text>
                  <Text className="mt-1 text-lg font-bold text-[#38324a]">
                    <AnimatedNumber value={template.checkTitles.length} />
                  </Text>
                </View>
              </View>
              {template.taskTitles.length ? (
                <View className="mt-4 gap-2">
                  <Text className="text-xs font-bold tracking-wide text-[#89788a]">
                    ПРИМЕР ЗАДАЧ
                  </Text>
                  {template.taskTitles.slice(0, 4).map((title) => (
                    <View key={title} className="flex-row items-start gap-2">
                      <CircleCheck size={15} color={theme.colors.primary} />
                      <Text className="flex-1 text-sm leading-5 text-[#766d7e]">{title}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
              <View className="mt-4 rounded-xl border border-[#e7d8e5] px-3 py-2.5">
                <Text className="text-xs leading-5 text-[#756c7c]">
                  Создать новый проект по шаблону можно в рабочей зоне сайта.
                </Text>
              </View>
            </View>
          ))
        : null}
      {templates.data && templates.data.length === 0 ? (
        <View className="rounded-2xl border border-dashed border-[#dccadd] bg-[#fff9fc] p-5">
          <Text className="text-base font-semibold text-[#38324a]">Пока нет шаблонов</Text>
          <Text className="mt-1 text-sm leading-5 text-[#756c7c]">
            Добавьте шаблон в рабочей зоне сайта — он появится и здесь.
          </Text>
        </View>
      ) : null}
    </AppFrame>
  );
};

export default TemplatesPage;
