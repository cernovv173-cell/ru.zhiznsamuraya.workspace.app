import { Link } from "expo-router";
import { ArrowRight, ChevronRight, CircleCheck, CircleDashed } from "lucide-react-native";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/text";
import { AnimatedMoney, AnimatedNumber } from "@/features/workspace/AnimatedNumber";
import type { WorkspaceProject } from "@/features/workspace/types";
import { formatDate } from "@/lib/format";
import { theme } from "@/lib/theme";

export const ProjectCard = ({ project }: { project: WorkspaceProject }) => {
  const completed = project.status === "COMPLETED";
  const todoCount = project.tasks.filter((task) => task.status !== "DONE").length;
  const received = project.payments.reduce(
    (sum, payment) => sum + BigInt(payment.amountKopecks),
    0n,
  );
  return (
    <Link href={{ pathname: "/projects/[projectId]", params: { projectId: project.id } }} asChild>
      <Pressable className="rounded-2xl border border-[#ded7ca] bg-[#fffcf6] p-4 shadow-sm">
        <View className="flex-row items-start justify-between gap-3">
          <View className="min-w-0 flex-1">
            <Text numberOfLines={2} className="text-base font-semibold text-[#222a31]">
              {project.title}
            </Text>
            <Text className="mt-1 text-sm text-[#686d70]">{project.clientName}</Text>
          </View>
          <View
            className={`rounded-full px-2.5 py-1 ${completed ? "bg-[#e5ebe5]" : "bg-[#f4e5df]"}`}
          >
            <Text
              className={`text-[10px] font-semibold ${completed ? "text-[#4d6857]" : "text-[#a84235]"}`}
            >
              {completed ? "Завершён" : project.status === "REVISION" ? "На доработке" : "В работе"}
            </Text>
          </View>
        </View>
        <View className="mt-4 flex-row flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#ebe7dc] pt-3">
          <View className="flex-row items-center gap-1.5">
            {todoCount ? (
              <CircleDashed size={14} color={theme.colors.warning} />
            ) : (
              <CircleCheck size={14} color={theme.colors.success} />
            )}
            <Text className="text-xs text-[#686d70]">
              <AnimatedNumber value={todoCount} /> задач
            </Text>
          </View>
          <View className="flex-row items-center gap-1.5">
            <Text className="text-xs text-[#686d70]">Срок: {formatDate(project.deadlineAt)}</Text>
          </View>
          <View className="ml-auto flex-row items-center gap-1 text-right">
            <AnimatedMoney
              kopecks={received.toString()}
              className="text-sm font-semibold text-[#2d3339]"
            />
            <Text className="text-xs text-[#686d70]">получено</Text>
          </View>
        </View>
        {project.nextAction ? (
          <View className="mt-3 flex-row items-center justify-between rounded-xl bg-[#efe9de] px-3 py-2.5">
            <View className="min-w-0 flex-1">
              <Text className="text-[10px] font-bold tracking-wide text-[#a84235]">
                СЛЕДУЮЩИЙ ШАГ
              </Text>
              <Text numberOfLines={1} className="mt-1 text-sm text-[#2d3339]">
                {project.nextAction}
              </Text>
            </View>
            <ArrowRight size={16} color={theme.colors.primary} />
          </View>
        ) : null}
      </Pressable>
    </Link>
  );
};

export const SectionHeading = ({
  title,
  href,
  action,
}: {
  title: string;
  href?: string;
  action?: string;
}) => (
  <View className="flex-row items-center justify-between">
    <Text className="text-lg font-semibold text-[#222a31]">{title}</Text>
    {href ? (
      <Link href={href as never} asChild>
        <Pressable className="flex-row items-center gap-1 px-1 py-2">
          <Text className="text-sm font-medium text-[#a84235]">{action ?? "Все"}</Text>
          <ChevronRight size={16} color={theme.colors.primary} />
        </Pressable>
      </Link>
    ) : null}
  </View>
);
