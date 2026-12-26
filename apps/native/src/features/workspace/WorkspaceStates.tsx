import { AlertCircle, RefreshCw } from "lucide-react-native";
import { ActivityIndicator, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { getApiErrorMessage } from "@/lib/api";
import { theme } from "@/lib/theme";

export const LoadingState = ({ label = "Загружаем рабочую зону…" }: { label?: string }) => (
  <View className="items-center justify-center rounded-2xl border border-[#e7dcc9] bg-[#fffaf1] px-6 py-10">
    <ActivityIndicator size="large" color={theme.colors.primary} />
    <Text className="mt-3 text-sm text-[#756d62]">{label}</Text>
  </View>
);

export const ErrorState = ({ error, retry }: { error: unknown; retry: () => void }) => (
  <View className="items-start gap-3 rounded-2xl border border-[#eac6b8] bg-[#fffaf3] p-5">
    <View className="flex-row items-center gap-2">
      <AlertCircle size={19} color={theme.colors.error} />
      <Text className="font-semibold text-[#95332c]">Не удалось загрузить данные</Text>
    </View>
    <Text className="text-sm leading-5 text-[#6b5d54]">{getApiErrorMessage(error)}</Text>
    <Button className="h-10 rounded-xl bg-[#a6332b]" onPress={retry}>
      <RefreshCw size={16} color={theme.colors.onPrimary} />
      <Text className="ml-2 font-medium text-[#fff8e9]">Повторить</Text>
    </Button>
  </View>
);
