import { Link } from "expo-router";
import { ArrowUpRight, BellRing, CalendarClock, CircleAlert, RefreshCw } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/text";
import { AppFrame } from "@/features/navigation/AppFrame";
import { AnimatedMoney, AnimatedNumber } from "@/features/workspace/AnimatedNumber";
import { MetricCard } from "@/features/workspace/MetricCard";
import { ProjectCard, SectionHeading } from "@/features/workspace/WorkspaceCard";
import { ErrorState, LoadingState } from "@/features/workspace/WorkspaceStates";
import { useWorkspace } from "@/features/workspace/useWorkspace";
import { formatDate } from "@/lib/format";
import { theme } from "@/lib/theme";

const HomePage = () => {
  const workspace = useWorkspace();
  const [now, setNow] = useState(0);
  useEffect(() => {
    const updateNow = () => setNow(Date.now());
    const firstUpdate = setTimeout(updateNow, 0);
    const interval = setInterval(updateNow, 60_000);
    return () => {
      clearTimeout(firstUpdate);
      clearInterval(interval);
    };
  }, []);
  const projects = workspace.data?.projects ?? [];
  const clients = workspace.data?.clients ?? [];
  const activeProjects = projects.filter((project) => project.status !== "COMPLETED");
  const openTasks = projects.flatMap((project) =>
    project.tasks
      .filter((task) => task.status !== "DONE")
      .map((task) => ({ ...task, projectTitle: project.title })),
  );
  const waiting = openTasks.filter((task) => task.status === "WAITING_CLIENT");
  const overdue = openTasks.filter((task) => task.dueAt && new Date(task.dueAt).getTime() < now);
  const paid = projects.reduce(
    (sum, project) =>
      sum + project.payments.reduce((inner, payment) => inner + BigInt(payment.amountKopecks), 0n),
    0n,
  );
  const attention = [
    ...overdue
      .slice(0, 2)
      .map((task) => ({
        title: task.title,
        detail: `Просрочено · ${task.projectTitle}`,
        date: formatDate(task.dueAt),
        tone: "red" as const,
      })),
    ...waiting
      .slice(0, 2)
      .map((task) => ({
        title: task.title,
        detail: `Ждём клиента · ${task.projectTitle}`,
        date: formatDate(task.dueAt),
        tone: "sand" as const,
      })),
    ...projects
      .filter(
        (project) =>
          project.nextAction &&
          project.nextActionAt &&
          new Date(project.nextActionAt).getTime() < now,
      )
      .slice(0, 2)
      .map((project) => ({
        title: project.nextAction,
        detail: project.title,
        date: formatDate(project.nextActionAt),
        tone: "red" as const,
      })),
  ].slice(0, 4);

  return (
    <AppFrame title="Обзор" subtitle="Ваша работа — в одном месте" activeTab="home">
      <View className="overflow-hidden rounded-[24px] bg-[#202923] p-5 shadow-md sm:p-6">
        <View className="absolute -right-8 -top-12 h-44 w-44 rounded-full border border-white/10" />
        <Text className="text-xs font-bold tracking-[2px] text-[#d8ba92]">РАБОЧИЙ РИТМ</Text>
        <Text className="mt-2 max-w-xl text-2xl font-semibold leading-8 text-[#fff8ee]">
          {activeProjects.length ? "Держите важное под контролем." : "Всё готово к новому проекту."}
        </Text>
        <Text className="mt-2 max-w-xl text-sm leading-6 text-[#d2d6cc]">
          {openTasks.length
            ? `Сейчас у вас ${openTasks.length} открытых ${openTasks.length === 1 ? "задача" : "задач"}. Мы подсветили то, что требует внимания.`
            : "Проекты и клиенты синхронизируются с рабочей зоной сайта."}
        </Text>
        <Link href="/projects" asChild>
          <Pressable className="mt-4 self-start flex-row items-center gap-2 rounded-xl bg-[#a3483b] px-4 py-3">
            <Text className="text-sm font-semibold text-[#fff8ee]">Открыть проекты</Text>
            <ArrowUpRight size={16} color={theme.colors.onPrimary} />
          </Pressable>
        </Link>
      </View>

      {workspace.isLoading ? <LoadingState /> : null}
      {workspace.isError ? (
        <ErrorState error={workspace.error} retry={() => void workspace.refetch()} />
      ) : null}

      {workspace.data ? (
        <>
          <View className="flex-row gap-3">
            <MetricCard
              label="В РАБОТЕ"
              value={activeProjects.length}
              detail="Активные проекты"
              tone="red"
            />
            <MetricCard label="КЛИЕНТЫ" value={clients.length} detail="В вашей базе" tone="green" />
          </View>
          <View className="flex-row gap-3">
            <MetricCard
              label="ЗАДАЧИ"
              value={openTasks.length}
              detail="Открытые пункты"
              tone="sand"
            />
            <View className="min-h-[126px] flex-1 rounded-2xl border border-[#e4ded2] bg-[#fffdf8] p-4 shadow-sm">
              <Text className="text-[10px] font-bold tracking-[1.5px] text-[#838178]">
                ПОЛУЧЕНО
              </Text>
              <AnimatedMoney
                className="mt-3 text-xl font-bold tracking-tight text-[#4c7157]"
                kopecks={paid.toString()}
              />
              <Text className="mt-1 text-xs leading-4 text-[#77776f]">По всем проектам</Text>
            </View>
          </View>

          <View className="rounded-2xl border border-[#e4ded2] bg-[#fffdf8] p-4">
            <View className="flex-row items-center justify-between gap-3">
              <SectionHeading title="Что требует внимания" />
              {attention.length > 0 ? (
                <View className="rounded-full bg-[#f7e9e2] px-2 py-1">
                  <Text className="text-xs font-semibold text-[#963d32]">
                    <AnimatedNumber value={attention.length} />
                  </Text>
                </View>
              ) : null}
            </View>
            {attention.length ? (
              <View className="mt-2">
                {attention.map((item, index) => (
                  <View
                    key={`${item.title}-${index}`}
                    className="flex-row items-center gap-3 border-t border-[#eee9df] py-3"
                  >
                    <View
                      className={`h-9 w-9 items-center justify-center rounded-xl ${item.tone === "red" ? "bg-[#f7e9e2]" : "bg-[#f2ebdc]"}`}
                    >
                      {item.tone === "red" ? (
                        <CircleAlert size={17} color={theme.colors.error} />
                      ) : (
                        <BellRing size={17} color={theme.colors.warning} />
                      )}
                    </View>
                    <View className="min-w-0 flex-1">
                      <Text numberOfLines={1} className="text-sm font-semibold text-[#34382f]">
                        {item.title}
                      </Text>
                      <Text numberOfLines={1} className="mt-0.5 text-xs text-[#77776f]">
                        {item.detail}
                      </Text>
                    </View>
                    <Text className="text-xs font-medium text-[#77776f]">{item.date}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <View className="mt-3 flex-row items-center gap-2 rounded-xl bg-[#e9eee5] p-3">
                <CalendarClock size={17} color={theme.colors.success} />
                <Text className="flex-1 text-sm text-[#4c7157]">
                  Срочных дел пока нет. Хорошее начало.
                </Text>
              </View>
            )}
            <Link href="/settings" asChild>
              <Pressable className="mt-1 flex-row items-center gap-2 self-start px-1 py-2">
                <Text className="text-xs font-medium text-[#963d32]">Настроить напоминания</Text>
                <ArrowUpRight size={14} color={theme.colors.primary} />
              </Pressable>
            </Link>
          </View>

          <View className="gap-3">
            <SectionHeading title="Недавно обновлялись" href="/projects" action="Все проекты" />
            {projects.length ? (
              projects
                .slice(0, 3)
                .map((project) => <ProjectCard key={project.id} project={project} />)
            ) : (
              <View className="rounded-2xl border border-dashed border-[#d8cdbd] bg-[#fffdf8] p-5">
                <Text className="text-base font-semibold text-[#34382f]">Пока нет проектов</Text>
                <Text className="mt-1 text-sm leading-5 text-[#77776f]">
                  Создайте проект на сайте — он автоматически появится здесь.
                </Text>
              </View>
            )}
          </View>
          <View className="flex-row items-center justify-center gap-2 py-2">
            <RefreshCw size={13} color="#8b8b83" />
            <Text className="text-xs text-[#8b8b83]">
              Данные обновляются онлайн · <AnimatedNumber value={projects.length} /> проектов
            </Text>
          </View>
        </>
      ) : null}
    </AppFrame>
  );
};

export default HomePage;
