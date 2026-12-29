import { queryOptions, useQuery } from "@tanstack/react-query";
import { getMe } from "@/lib/auth.functions";

export const meQuery = queryOptions({ queryKey: ["me"], queryFn: () => getMe() });

export function useAuth() {
  const { data, isLoading } = useQuery(meQuery);
  return {
    me: data ?? null,
    isLoading,
    isAdmin: !!data?.isAdmin,
    isPending: !!data && !data.hasAccess,
  };
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
