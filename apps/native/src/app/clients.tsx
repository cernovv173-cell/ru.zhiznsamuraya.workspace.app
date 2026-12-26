import { Link } from "expo-router";
import { BriefcaseBusiness, CircleUserRound, Search } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";

import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { AppFrame } from "@/features/navigation/AppFrame";
import { AnimatedNumber } from "@/features/workspace/AnimatedNumber";
import { ErrorState, LoadingState } from "@/features/workspace/WorkspaceStates";
import { useWorkspace } from "@/features/workspace/useWorkspace";
import { theme } from "@/lib/theme";

const clientStatus = (status: string) => {
  if (status === "ACTIVE") return "Активный";
  if (status === "PAUSED") return "Пауза";
  if (status === "ARCHIVED") return "Архив";
  return "Новый";
};

const ClientsPage = () => {
  const workspace = useWorkspace();
  const [search, setSearch] = useState("");
  const sourceClients = workspace.data?.clients;
  const clients = useMemo(() => sourceClients ?? [], [sourceClients]);
  const filtered = useMemo(() => {
    const normalized = search.trim().toLocaleLowerCase("ru-RU");
    return clients.filter(
      (client) =>
        !normalized ||
        `${client.name} ${client.company} ${client.phone} ${client.email}`
          .toLocaleLowerCase("ru-RU")
          .includes(normalized),
    );
  }, [clients, search]);
  const projectCountByClient = useMemo(() => {
    const counts = new Map<string, number>();
    for (const project of workspace.data?.projects ?? [])
      counts.set(project.clientId, (counts.get(project.clientId) ?? 0) + 1);
    return counts;
  }, [workspace.data?.projects]);

  return (
    <AppFrame title="Клиенты" subtitle="Контакты и проекты заказчиков" activeTab="clients">
      <View className="rounded-2xl border border-[#e7dcc9] bg-[#fffaf1] p-4">
        <View className="flex-row items-center gap-3">
          <View className="h-11 w-11 items-center justify-center rounded-2xl bg-[#e7eee3]">
            <CircleUserRound size={20} color={theme.colors.success} />
          </View>
          <View className="flex-1">
            <Text className="text-xs font-bold tracking-[1.5px] text-[#8a806e]">
              КЛИЕНТСКАЯ БАЗА
            </Text>
            <Text className="mt-1 text-2xl font-bold text-[#252720]">
              <AnimatedNumber value={clients.length} />
            </Text>
          </View>
        </View>
        <View className="mt-4 flex-row items-center gap-2 rounded-xl border border-[#e7dcc9] bg-white px-3">
          <Search size={17} color="#8a8073" />
          <Input
            accessibilityLabel="Поиск клиентов"
            className="h-11 flex-1 border-0 bg-transparent px-0 shadow-none"
            onChangeText={setSearch}
            placeholder="Имя, компания, телефон"
            value={search}
          />
        </View>
      </View>
      {workspace.isLoading ? <LoadingState label="Синхронизируем клиентов…" /> : null}
      {workspace.isError ? (
        <ErrorState error={workspace.error} retry={() => void workspace.refetch()} />
      ) : null}
      {workspace.data ? (
        <View className="gap-3">
          {filtered.length ? (
            filtered.map((client) => (
              <Link
                key={client.id}
                href={{ pathname: "/clients/[clientId]", params: { clientId: client.id } }}
                asChild
              >
                <Pressable className="rounded-2xl border border-[#e7dcc9] bg-[#fffaf1] p-4 shadow-sm">
                  <View className="flex-row items-start gap-3">
                    <View className="h-11 w-11 items-center justify-center rounded-full bg-[#efe5d3]">
                      <Text className="text-base font-bold text-[#92703e]">
                        {client.name.trim().charAt(0).toLocaleUpperCase("ru-RU") || "К"}
                      </Text>
                    </View>
                    <View className="min-w-0 flex-1">
                      <View className="flex-row items-center justify-between gap-2">
                        <Text
                          numberOfLines={1}
                          className="flex-1 text-base font-semibold text-[#252720]"
                        >
                          {client.name}
                        </Text>
                        <Text className="text-[10px] font-semibold text-[#756d62]">
                          {clientStatus(client.status)}
                        </Text>
                      </View>
                      <Text numberOfLines={1} className="mt-1 text-sm text-[#756d62]">
                        {client.company || client.phone || "Контакт не указан"}
                      </Text>
                      <View className="mt-3 flex-row items-center gap-1.5">
                        <BriefcaseBusiness size={13} color={theme.colors.primary} />
                        <Text className="text-xs text-[#756d62]">
                          <AnimatedNumber value={projectCountByClient.get(client.id) ?? 0} />{" "}
                          проектов
                        </Text>
                      </View>
                    </View>
                  </View>
                  {client.nextContactAction ? (
                    <View className="mt-3 rounded-xl bg-[#f1e7d6] px-3 py-2">
                      <Text className="text-[10px] font-bold tracking-wide text-[#a6332b]">
                        СЛЕДУЮЩИЙ КОНТАКТ
                      </Text>
                      <Text numberOfLines={2} className="mt-1 text-sm text-[#31352d]">
                        {client.nextContactAction}
                      </Text>
                    </View>
                  ) : null}
                </Pressable>
              </Link>
            ))
          ) : (
            <View className="items-center rounded-2xl border border-dashed border-[#d8c9b2] bg-[#fffaf1] px-5 py-9">
              <Text className="text-base font-semibold text-[#31352d]">Клиенты не найдены</Text>
              <Text className="mt-1 text-center text-sm leading-5 text-[#756d62]">
                Измените поисковый запрос или добавьте клиента на сайте.
              </Text>
            </View>
          )}
          <Text className="px-1 text-center text-xs text-[#928878]">
            Карточки обновляются из общей рабочей базы
          </Text>
        </View>
      ) : null}
    </AppFrame>
  );
};

export default ClientsPage;
