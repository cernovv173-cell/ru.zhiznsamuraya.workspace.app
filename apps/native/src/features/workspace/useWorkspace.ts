import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/features/auth/useAuth";
import { getWorkspace } from "@/features/workspace/workspace.api";

export const workspaceQueryKey = ["workspace"] as const;

export const useWorkspace = () => {
  const { token } = useAuth();
  return useQuery({
    queryKey: workspaceQueryKey,
    queryFn: ({ signal }) => {
      if (!token) throw new Error("Сессия завершилась. Войдите снова.");
      return getWorkspace(token, signal);
    },
    enabled: Boolean(token),
    staleTime: 20_000,
    refetchOnWindowFocus: true,
  });
};
