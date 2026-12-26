import { CircleCheck, CircleX, Info, TriangleAlert } from "lucide-react-native";
import { ActivityIndicator } from "react-native";
import { Toaster } from "sonner";

import { theme } from "@/lib/theme";

export const AppToaster = () => (
  <Toaster
    position="bottom-right"
    richColors
    closeButton
    icons={{
      success: <CircleCheck size={20} color={theme.colors.success} />,
      error: <CircleX size={20} color={theme.colors.error} />,
      info: <Info size={20} color={theme.colors.primary} />,
      warning: <TriangleAlert size={20} color={theme.colors.warning} />,
      loading: <ActivityIndicator color={theme.colors.primary} />,
    }}
  />
);
