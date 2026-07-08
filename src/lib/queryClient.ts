import { QueryClient } from "@tanstack/react-query";

/**
 * QueryClient global. TanStack Query es la fuente de verdad del estado de
 * servidor (doc 02 §2): cache, revalidación, reintentos y estados de carga/error
 * consistentes. El estado de UI puramente local vive en Zustand, no aquí.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: 0,
    },
  },
});
