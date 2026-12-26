import { BriefcaseBusiness, Search, SlidersHorizontal } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";

import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { AppFrame } from "@/features/navigation/AppFrame";
import { AnimatedNumber } from "@/features/workspace/AnimatedNumber";
import { ProjectCard, SectionHeading } from "@/features/workspace/WorkspaceCard";
import { ErrorState, LoadingState } from "@/features/workspace/WorkspaceStates";
import { useWorkspace } from "@/features/workspace/useWorkspace";
import { theme } from "@/lib/theme";

type FilterKey = "all" | "active" | "completed";

const filters: { key: FilterKey; label: string }[] = [
  { key: "all", label: "Все" },
  { key: "active", label: "В работе" },
  { key: "completed", label: "Завершены" },
];

const ProjectsPage = () => {
  const workspace = useWorkspace();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");
  const sourceProjects = workspace.data?.projects;
  const projects = useMemo(() => sourceProjects ?? [], [sourceProjects]);
  const filtered = useMemo(() => {
    const normalized = search.trim().toLocaleLowerCase("ru-RU");
    return projects.filter((project) => {
      const matchesSearch =
        !normalized ||
        `${project.title} ${project.clientName}`.toLocaleLowerCase("ru-RU").includes(normalized);
      const matchesFilter =
        filter === "all" ||
        (filter === "active" ? project.status !== "COMPLETED" : project.status === "COMPLETED");
      return matchesSearch && matchesFilter;
    });
  }, [filter, projects, search]);

  return (
    <AppFrame title="Проекты" subtitle="Все проекты и текущие дела" activeTab="projects">
      <View className="rounded-2xl border border-[#e4ded2] bg-[#fffdf8] p-4">
        <View className="flex-row items-center gap-3">
          <View className="h-11 w-11 items-center justify-center rounded-2xl bg-[#f7e9e2]">
            <BriefcaseBusiness size={20} color={theme.colors.primary} />
          </View>
          <View className="flex-1">
            <Text className="text-xs font-bold tracking-[1.5px] text-[#838178]">ПОРТФОЛИО</Text>
            <Text className="mt-1 text-2xl font-bold text-[#252923]">
              <AnimatedNumber value={projects.length} />
            </Text>
          </View>
          <View className="items-end">
            <Text className="text-xs text-[#77776f]">активных</Text>
            <Text className="mt-1 text-base font-semibold text-[#4c7157]">
              <AnimatedNumber
                value={projects.filter((project) => project.status !== "COMPLETED").length}
              />
            </Text>
          </View>
        </View>
        <View className="mt-4 flex-row items-center gap-2 rounded-xl border border-[#e4ded2] bg-white px-3">
          <Search size={17} color="#8b8b83" />
          <Input
            accessibilityLabel="Поиск проектов"
            className="h-11 flex-1 border-0 bg-transparent px-0 shadow-none"
            onChangeText={setSearch}
            placeholder="Проект или клиент"
            value={search}
          />
        </View>
        <View className="mt-3 flex-row items-center gap-2">
          <SlidersHorizontal size={15} color="#8b8b83" />
          {filters.map((item) => {
            const selected = filter === item.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                className={`rounded-full px-3 py-2 ${selected ? "bg-[#202923]" : "bg-[#f1ece3]"}`}
                onPress={() => setFilter(item.key)}
              >
                <Text
                  className={`text-xs font-semibold ${selected ? "text-[#fff8ee]" : "text-[#696960]"}`}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {workspace.isLoading ? <LoadingState label="Синхронизируем проекты…" /> : null}
      {workspace.isError ? (
        <ErrorState error={workspace.error} retry={() => void workspace.refetch()} />
      ) : null}
      {workspace.data ? (
        <View className="gap-3">
          <SectionHeading
            title={search || filter !== "all" ? `Найдено: ${filtered.length}` : "Ваши проекты"}
          />
          {filtered.length ? (
            filtered.map((project) => <ProjectCard key={project.id} project={project} />)
          ) : (
            <View className="items-center rounded-2xl border border-dashed border-[#d8cdbd] bg-[#fffdf8] px-5 py-9">
              <Text className="text-base font-semibold text-[#34382f]">Проекты не найдены</Text>
              <Text className="mt-1 text-center text-sm leading-5 text-[#77776f]">
                Измените запрос или фильтр. Новые проекты можно создать в рабочей зоне сайта.
              </Text>
            </View>
          )}
          <Text className="px-1 text-center text-xs text-[#929087]">
            Изменения синхронизируются с сайтом
          </Text>
        </View>
      ) : null}
    </AppFrame>
  );
};

export default ProjectsPage;
