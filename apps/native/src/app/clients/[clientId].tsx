import { useLocalSearchParams } from "expo-router";
import { Link } from "expo-router";
import {
  BriefcaseBusiness,
  CalendarClock,
  Globe2,
  Mail,
  Phone,
  UserRound,
} from "lucide-react-native";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/text";
import { AppFrame } from "@/features/navigation/AppFrame";
import { AnimatedNumber } from "@/features/workspace/AnimatedNumber";
import { ProjectCard } from "@/features/workspace/WorkspaceCard";
import { ErrorState, LoadingState } from "@/features/workspace/WorkspaceStates";
import { useWorkspace } from "@/features/workspace/useWorkspace";
import { formatDateLong } from "@/lib/format";
import { theme } from "@/lib/theme";

const ClientDetailPage = () => {
  const { clientId } = useLocalSearchParams<{ clientId: string }>();
  const workspace = useWorkspace();
  const client = workspace.data?.clients.find((item) => item.id === clientId);
  const projects =
    workspace.data?.projects.filter((project) => project.clientId === clientId) ?? [];

  if (workspace.isLoading)
    return (
      <AppFrame title="Клиент" subtitle="Карточка контакта" activeTab="clients" back>
        <LoadingState label="Загружаем карточку…" />
      </AppFrame>
    );
  if (workspace.isError)
    return (
      <AppFrame title="Клиент" activeTab="clients" back>
        <ErrorState error={workspace.error} retry={() => void workspace.refetch()} />
      </AppFrame>
    );
  if (!client)
    return (
      <AppFrame title="Клиент не найден" activeTab="clients" back>
        <View className="rounded-2xl border border-[#e4ded2] bg-[#fffdf8] p-5">
          <Text className="text-base font-semibold text-[#34382f]">Контакт недоступен</Text>
          <Text className="mt-1 text-sm leading-5 text-[#77776f]">
            Обновите список клиентов и попробуйте снова.
          </Text>
        </View>
      </AppFrame>
    );

  return (
    <AppFrame
      title={client.name}
      subtitle={client.company || "Карточка клиента"}
      activeTab="clients"
      back
    >
      <View className="rounded-2xl bg-[#202923] p-5">
        <View className="h-12 w-12 items-center justify-center rounded-2xl bg-white/10">
          <UserRound size={23} color="#d8ba92" />
        </View>
        <Text className="mt-3 text-2xl font-semibold text-[#fff8ee]">{client.name}</Text>
        {client.company ? (
          <Text className="mt-1 text-sm text-[#d2d6cc]">{client.company}</Text>
        ) : null}
        <View className="mt-4 flex-row items-center justify-between rounded-xl bg-white/10 px-3 py-2.5">
          <Text className="text-sm text-[#d2d6cc]">Статус</Text>
          <Text className="text-sm font-semibold text-[#fff8ee]">
            {client.status === "ACTIVE"
              ? "Активный"
              : client.status === "PAUSED"
                ? "Пауза"
                : client.status === "ARCHIVED"
                  ? "Архив"
                  : "Новый контакт"}
          </Text>
        </View>
      </View>

      <View className="rounded-2xl border border-[#e4ded2] bg-[#fffdf8] p-4">
        <Text className="text-lg font-semibold text-[#252923]">Контакты</Text>
        <View className="mt-2 gap-1">
          {client.phone ? (
            <View className="flex-row items-center gap-3 border-t border-[#eee9df] py-3">
              <Phone size={16} color={theme.colors.primary} />
              <View className="flex-1">
                <Text className="text-xs text-[#838178]">Телефон</Text>
                <Text className="mt-0.5 text-sm font-medium text-[#34382f]">{client.phone}</Text>
              </View>
            </View>
          ) : null}
          {client.email ? (
            <View className="flex-row items-center gap-3 border-t border-[#eee9df] py-3">
              <Mail size={16} color={theme.colors.primary} />
              <View className="flex-1">
                <Text className="text-xs text-[#838178]">Электронная почта</Text>
                <Text className="mt-0.5 text-sm font-medium text-[#34382f]">{client.email}</Text>
              </View>
            </View>
          ) : null}
          {client.website ? (
            <View className="flex-row items-center gap-3 border-t border-[#eee9df] py-3">
              <Globe2 size={16} color={theme.colors.primary} />
              <View className="flex-1">
                <Text className="text-xs text-[#838178]">Сайт</Text>
                <Text className="mt-0.5 text-sm font-medium text-[#34382f]">{client.website}</Text>
              </View>
            </View>
          ) : null}
          {!client.phone && !client.email && !client.website ? (
            <Text className="mt-2 text-sm text-[#77776f]">Контактные данные не указаны.</Text>
          ) : null}
        </View>
      </View>

      {client.nextContactAction ? (
        <View className="rounded-2xl border border-[#e4ded2] bg-[#fffdf8] p-4">
          <View className="flex-row items-center gap-2">
            <CalendarClock size={18} color={theme.colors.warning} />
            <Text className="text-base font-semibold text-[#252923]">Следующий контакт</Text>
          </View>
          <Text className="mt-3 text-sm leading-6 text-[#34382f]">{client.nextContactAction}</Text>
          <Text className="mt-2 text-xs text-[#77776f]">
            {formatDateLong(client.nextContactAt)}
          </Text>
        </View>
      ) : null}
      {client.notes ? (
        <View className="rounded-2xl border border-[#e4ded2] bg-[#fffdf8] p-4">
          <Text className="text-[10px] font-bold tracking-wide text-[#838178]">ЗАМЕТКИ</Text>
          <Text className="mt-2 text-sm leading-6 text-[#55564f]">{client.notes}</Text>
        </View>
      ) : null}

      <View className="gap-3">
        <View className="flex-row items-center justify-between">
          <Text className="text-lg font-semibold text-[#252923]">Проекты</Text>
          <View className="flex-row items-center gap-1">
            <BriefcaseBusiness size={14} color={theme.colors.primary} />
            <Text className="text-xs font-semibold text-[#77776f]">
              <AnimatedNumber value={projects.length} />
            </Text>
          </View>
        </View>
        {projects.length ? (
          projects.map((project) => <ProjectCard key={project.id} project={project} />)
        ) : (
          <View className="rounded-2xl border border-dashed border-[#d8cdbd] bg-[#fffdf8] p-4">
            <Text className="text-sm leading-5 text-[#77776f]">
              У этого клиента пока нет проектов.
            </Text>
          </View>
        )}
      </View>
      <Link href="/clients" asChild>
        <Pressable className="items-center rounded-xl border border-[#e4ded2] bg-[#fffdf8] py-3">
          <Text className="text-sm font-semibold text-[#963d32]">Вернуться к клиентам</Text>
        </Pressable>
      </Link>
    </AppFrame>
  );
};

export default ClientDetailPage;
