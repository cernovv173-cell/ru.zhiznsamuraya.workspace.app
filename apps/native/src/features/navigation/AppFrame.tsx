import { Link, useRouter } from "expo-router";
import {
  BookOpenText,
  BriefcaseBusiness,
  ChevronLeft,
  CircleUserRound,
  Fingerprint,
  House,
  LockKeyhole,
} from "lucide-react-native";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Text } from "@/components/ui/text";
import { useAuth } from "@/features/auth/useAuth";
import { theme } from "@/lib/theme";

type TabKey = "home" | "projects" | "clients" | "templates" | "settings";
type AppFrameProps = {
  title: string;
  subtitle?: string;
  activeTab: TabKey;
  children: React.ReactNode;
  back?: boolean;
};

const tabs: { key: TabKey; label: string; href: string; icon: typeof House }[] = [
  { key: "home", label: "Обзор", href: "/", icon: House },
  { key: "projects", label: "Проекты", href: "/projects", icon: BriefcaseBusiness },
  { key: "clients", label: "Клиенты", href: "/clients", icon: CircleUserRound },
  { key: "templates", label: "Шаблоны", href: "/templates", icon: BookOpenText },
  { key: "settings", label: "Защита", href: "/settings", icon: Fingerprint },
];

export const AppFrame = ({ title, subtitle, activeTab, children, back = false }: AppFrameProps) => {
  const router = useRouter();
  const { username, lockNow } = useAuth();
  return (
    <SafeAreaView className="flex-1 bg-[#202d37]" edges={["top", "left", "right"]}>
      <View className="flex-1">
        <View className="border-b border-[#344553] bg-[#202d37] px-4 pb-3 pt-2 sm:px-6">
          <View className="mx-auto w-full max-w-3xl flex-row items-center gap-3">
            {back ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Назад"
                className="h-10 w-10 items-center justify-center rounded-xl bg-white/10"
                onPress={() => router.back()}
              >
                <ChevronLeft size={22} color={theme.colors.onPrimary} />
              </Pressable>
            ) : (
              <View className="h-10 w-10 items-center justify-center rounded-full border border-[#b88a4b]/70 bg-[#a84235]">
                <View className="absolute inset-1 rounded-full border border-white/40" />
                <Text className="text-lg font-semibold text-[#fffaf2]">武</Text>
              </View>
            )}
            <View className="min-w-0 flex-1">
              <Text className="text-xs font-bold tracking-[2px] text-[#b88a4b]">ЖИЗНЬ САМУРАЯ</Text>
              <Text numberOfLines={1} className="mt-0.5 text-lg font-semibold text-[#fffaf2]">
                {title}
              </Text>
            </View>
            <Pressable
              accessibilityLabel="Заблокировать приложение"
              accessibilityRole="button"
              className="h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-white/10"
              onPress={lockNow}
            >
              <LockKeyhole size={18} color={theme.colors.sand} />
            </Pressable>
          </View>
          {subtitle ? (
            <Text className="mx-auto mt-2 w-full max-w-3xl text-sm text-[#d3d7d8]">{subtitle}</Text>
          ) : null}
          <Text className="mx-auto mt-1 w-full max-w-3xl text-[11px] text-[#bfc4c3]">
            {username ? `Вошли как ${username}` : "Синхронизация через интернет"}
          </Text>
        </View>

        <ScrollView
          className="flex-1 bg-[#f4f0e7]"
          contentContainerStyle={{
            alignItems: "center",
            paddingHorizontal: 16,
            paddingTop: 20,
            paddingBottom: 26,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <View className="w-full max-w-3xl gap-4">{children}</View>
        </ScrollView>

        <SafeAreaView className="border-t border-[#ded7ca] bg-[#fffcf6]" edges={["bottom"]}>
          <View className="mx-auto w-full max-w-3xl flex-row justify-around px-1 pt-2">
            {tabs.map(({ key, label, href, icon: Icon }) => {
              const selected = key === activeTab;
              return (
                <Link key={key} href={href as never} asChild>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    className="min-w-[56px] flex-1 items-center gap-1 rounded-xl px-1 py-1.5"
                  >
                    <Icon
                      size={19}
                      color={selected ? theme.colors.primary : "#77736d"}
                      strokeWidth={selected ? 2.4 : 1.8}
                    />
                    <Text
                      numberOfLines={1}
                      className={`text-[10px] ${selected ? "font-semibold text-[#a84235]" : "text-[#686d70]"}`}
                    >
                      {label}
                    </Text>
                  </Pressable>
                </Link>
              );
            })}
          </View>
        </SafeAreaView>
      </View>
    </SafeAreaView>
  );
};
