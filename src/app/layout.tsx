import type { Metadata, Viewport } from "next";
import { AppShell } from "@/components/xflow/AppShell";
import { getOptionalAuth } from "@/server/auth";
import { hasRole, SCHEDULING_ROLES } from "@/lib/roles";
import type { RunningPanelTimerInfo } from "@/domains/timebook/types";
import "./globals.css";

export const metadata: Metadata = {
  title: "X-Flow by X-Motion — Operating System Automóvel",
  description:
    "Sistema operativo inteligente para empresas de proteção, personalização e acabamento automóvel.",
  manifest: "/manifest.json",
  icons: {
    icon: "/favicon.ico",
  },
};

export const viewport: Viewport = {
  themeColor: "#050606",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const auth = await getOptionalAuth();
  let hiddenHrefs: string[] = [];
  let initialActiveTimer: RunningPanelTimerInfo | null = null;
  if (auth?.organizationId) {
    try {
      const { getOrganizationSettings } = await import("@/server/settings");
      const settings = await getOrganizationSettings(auth.organizationId);
      hiddenHrefs = settings.sidebarVisibleItems;
    } catch {
      hiddenHrefs = [];
    }
    if (hasRole(auth.role, SCHEDULING_ROLES)) {
      try {
        const { getActiveRunningPanelTimer } = await import("@/server/timebook");
        initialActiveTimer = await getActiveRunningPanelTimer(auth.organizationId, auth.name);
      } catch {
        initialActiveTimer = null;
      }
    }
  }

  return (
    <html lang="pt-PT" className="dark" suppressHydrationWarning>
      <body className="bg-[#050606] text-[#f1ede5] min-h-screen" suppressHydrationWarning>
        <AppShell
          user={auth ? { name: auth.name, email: auth.email, role: auth.role } : null}
          hiddenHrefs={hiddenHrefs}
          initialActiveTimer={initialActiveTimer}
        >
          {children}
        </AppShell>
      </body>
    </html>
  );
}
