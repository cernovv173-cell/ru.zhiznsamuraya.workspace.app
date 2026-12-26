import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Platform } from "react-native";

import { useAuth } from "@/features/auth/useAuth";
import {
  isLocalReminderEnabled,
  refreshLocalReminders,
} from "@/features/notifications/localReminders";
import { workspaceQueryKey } from "@/features/workspace/useWorkspace";
import { getWorkspace } from "@/features/workspace/workspace.api";

export const ReminderSync = () => {
  const { token, stage } = useAuth();
  const [enabled, setEnabled] = useState(false);
  const workspace = useQuery({
    queryKey: workspaceQueryKey,
    queryFn: ({ signal }) => {
      if (!token) throw new Error("Сессия завершилась.");
      return getWorkspace(token, signal);
    },
    enabled: Boolean(token) && stage === "ready" && Platform.OS !== "web",
    staleTime: 20_000,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    let active = true;
    if (Platform.OS === "web" || stage !== "ready") return;
    void isLocalReminderEnabled().then((value) => {
      if (active) setEnabled(value);
    });
    return () => {
      active = false;
    };
  }, [stage]);

  useEffect(() => {
    if (!enabled || stage !== "ready" || !workspace.data || Platform.OS === "web") return;
    void refreshLocalReminders(workspace.data).catch(() => undefined);
  }, [enabled, stage, workspace.data]);

  return null;
};
