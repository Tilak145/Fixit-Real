"use client";

import { useState, type PropsWithChildren } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { DesignThemeProvider, type DesignTheme } from "./design-theme-provider";

import { AppErrorBoundary } from "@/components/app/error-boundary";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/lib/auth-context";
import { createAppQueryClient } from "@/lib/query-client";
import { I18nProvider } from "@/lib/i18n/client";
import type { Locale } from "@/lib/i18n/locales";

export function AppProviders({
  children,
  designTheme,
  locale,
}: PropsWithChildren<{ designTheme: DesignTheme; locale: Locale }>) {
  const [queryClient] = useState(createAppQueryClient);

  return (
    <AppErrorBoundary>
      <DesignThemeProvider designTheme={designTheme}>
        <I18nProvider locale={locale}>
          <QueryClientProvider client={queryClient}>
            <AuthProvider>
              <TooltipProvider>
                {children}
                <Toaster position="top-right" richColors closeButton />
              </TooltipProvider>
            </AuthProvider>
          </QueryClientProvider>
        </I18nProvider>
      </DesignThemeProvider>
    </AppErrorBoundary>
  );
}
