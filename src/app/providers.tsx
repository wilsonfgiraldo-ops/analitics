import type { ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import { ThemeProvider } from "../context/ThemeContext";
import { AppWrapper } from "../components/common/PageMeta";
import { queryClient } from "../lib/queryClient";
import i18n from "../lib/i18n";

/**
 * Punto único de composición de providers globales (doc 02 §2).
 * Orden: i18n → estado de servidor (React Query) → tema → metadatos de página.
 * Los providers de sesión/tenant se añadirán en el Sprint 1.
 */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <AppWrapper>{children}</AppWrapper>
        </ThemeProvider>
      </QueryClientProvider>
    </I18nextProvider>
  );
}
