"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Car,
  FileText,
  Calendar,
  Layers,
  ClipboardCheck,
  Package,
  Wrench,
  UserCheck,
  ShieldCheck,
  BarChart2,
  Settings,
  ChevronsLeft,
  ChevronsRight,
  Key,
  Wallet,
  Building2,
  Clock,
  CheckSquare,
  ScanSearch,
  Box,
  Palette,
  Monitor,
  Globe,
  ExternalLink,
  MessageSquare,
  Calculator,
  Megaphone,
  StickyNote,
  Target,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Logo } from "@/components/xflow/Logo";
import { publicSiteUrl } from "@/lib/site-link";
import { cn } from "@/lib/utils";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

export interface NavSection {
  label: string;
  items: NavItem[];
}

export const MAIN_NAV: NavItem[] = [
  { label: "Centro de Comando", href: "/", icon: LayoutDashboard },
  { label: "O Meu Dia", href: "/my-day", icon: CheckSquare },
  { label: "Bloco de Notas", href: "/notes", icon: StickyNote },
];

export const NAV_SECTIONS: NavSection[] = [
  {
    label: "Operação",
    items: [
      { label: "Agenda", href: "/calendar", icon: Calendar },
      { label: "Produção", href: "/production", icon: Layers },
      { label: "Time Book", href: "/time-book", icon: Clock },
      { label: "Check-in", href: "/checkins", icon: ClipboardCheck },
      { label: "X-Flow Vision", href: "/vision", icon: ScanSearch },
      { label: "Simulador 3D", href: "/simulator", icon: Box },
      { label: "Stock e Materiais", href: "/stock", icon: Package },
      { label: "Ferramentas", href: "/tools", icon: Wrench },
    ],
  },
  {
    label: "Negócio",
    items: [
      { label: "Centro de Leads", href: "/leads", icon: Target },
      { label: "Mensagens", href: "/inbox", icon: MessageSquare },
      { label: "Marketing", href: "/marketing", icon: Megaphone },
      { label: "Gestor do Site", href: "/website", icon: Globe },
      { label: "Clientes", href: "/customers", icon: Users },
      { label: "Viaturas", href: "/vehicles", icon: Car },
      { label: "Orçamentos", href: "/quotes", icon: FileText },
      { label: "Calculadora", href: "/quotes/calculator", icon: Calculator },
      { label: "Portal B2B", href: "/b2b", icon: Building2 },
      { label: "Entregas", href: "/deliveries", icon: Key },
    ],
  },
  {
    label: "Gestão",
    items: [
      { label: "Equipa", href: "/team", icon: UserCheck },
      { label: "Finanças", href: "/finance", icon: Wallet },
      { label: "Garantias", href: "/warranties", icon: ShieldCheck },
      { label: "Relatórios", href: "/reports", icon: BarChart2 },
    ],
  },
  {
    label: "Sistema",
    items: [
      { label: "Configurações", href: "/settings", icon: Settings },
      { label: "Painel Oficina", href: "/shop-floor", icon: Monitor },
      { label: "Design System", href: "/design-system", icon: Palette },
    ],
  },
];

const FINANCIAL_HREFS = new Set(["/finance", "/reports", "/quotes", "/quotes/calculator"]);
const ADMIN_HREFS = new Set(["/settings"]);
const MANAGEMENT_HREFS = new Set(["/b2b", "/leads", "/inbox", "/marketing", "/website"]);

export function navSectionsForRole(role?: string, hiddenHrefs?: string[] | Set<string>): NavSection[] {
  const hideFinancials = role !== "admin" && role !== "workshop_manager";
  const hideAdmin = role !== "admin";
  const hideManagement = role !== "admin" && role !== "workshop_manager";
  const hiddenSet = hiddenHrefs instanceof Set ? hiddenHrefs : new Set(hiddenHrefs ?? []);

  return NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => {
      if (hiddenSet.has(item.href)) return false;
      if (hideFinancials && FINANCIAL_HREFS.has(item.href)) return false;
      if (hideAdmin && ADMIN_HREFS.has(item.href)) return false;
      if (hideManagement && MANAGEMENT_HREFS.has(item.href)) return false;
      return true;
    }),
  })).filter((section) => section.items.length > 0);
}

function NavLink({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const pathname = usePathname();
  const Icon = item.icon;
  const isActive =
    pathname === item.href ||
    (item.href !== "/" && (pathname?.startsWith(item.href + "/") || false));

  return (
    <Link
      href={item.href}
      className={cn(
        "group flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-all duration-150",
        isActive
          ? "bg-[#1f1b14] text-[#f7d46d] border border-[#d3a548]/40 shadow-[0_2px_12px_rgba(211,165,72,0.12)] font-semibold"
          : "text-[#a9adae] hover:text-[#f1ede5] hover:bg-white/[0.04] border border-transparent"
      )}
      title={collapsed ? item.label : undefined}
    >
      <Icon
        className={cn(
          "h-4 w-4 shrink-0 stroke-[1.75]",
          isActive ? "text-[#d3a548]" : "text-[#8a9092] group-hover:text-[#f1ede5]"
        )}
      />
      {!collapsed && <span className="truncate">{item.label}</span>}
    </Link>
  );
}

export function Sidebar({
  role,
  hiddenHrefs,
}: {
  role?: string;
  hiddenHrefs?: string[];
}) {
  const [collapsed, setCollapsed] = useState(false);
  const sections = navSectionsForRole(role, hiddenHrefs);

  return (
    <aside
      className={cn(
        "hidden lg:flex flex-col sticky top-0 h-screen border-r border-white/[0.08] bg-[#080a0b] py-5 transition-all duration-300 select-none z-30 shrink-0",
        collapsed ? "w-[80px] px-2.5" : "w-[240px] px-4"
      )}
      aria-label="Navegação Principal"
    >
      {/* Logo Container */}
      <div className={cn("flex items-center pb-2 px-1 shrink-0", collapsed && "justify-center")}>
        <Link href="/" aria-label="X-Flow Centro de Comando">
          <Logo variant={collapsed ? "symbol" : "full"} size="md" />
        </Link>
      </div>

      {/* Navigation Links */}
      <nav className="flex flex-col gap-1 flex-1 min-h-0 overflow-y-auto mt-4 pr-1">
        {MAIN_NAV.map((item) => (
          <NavLink key={item.href} item={item} collapsed={collapsed} />
        ))}

        {sections.map((section) => (
          <div key={section.label} className="flex flex-col gap-1 pt-4 mt-1 border-t border-white/[0.04]">
            {collapsed ? null : (
              <span className="px-3 pt-1 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#8a9092]">
                {section.label}
              </span>
            )}
            {section.items.map((item) => (
              <NavLink key={item.href} item={item} collapsed={collapsed} />
            ))}
          </div>
        ))}
      </nav>

      {/* Pinned Settings + Collapse Action */}
      <div className="pt-3 border-t border-white/[0.06] shrink-0 flex flex-col gap-1">
        {publicSiteUrl && (
          <a
            href={publicSiteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              "flex w-full items-center gap-3 rounded-sm px-3 py-2 text-xs font-medium text-[#8a9092] hover:bg-white/[0.04] hover:text-[#f1ede5] transition-colors cursor-pointer",
              collapsed && "justify-center"
            )}
            title={collapsed ? "Abrir o site público" : undefined}
          >
            <Globe className="h-4 w-4 shrink-0" />
            {!collapsed && (
              <>
                <span className="flex-1 text-left">Site público</span>
                <ExternalLink className="h-3.5 w-3.5 opacity-60" />
              </>
            )}
          </a>
        )}
        {role === "admin" && (
          <Link
            href="/settings?tab=sidebar"
            className={cn(
              "flex w-full items-center gap-3 rounded-sm px-3 py-2 text-xs font-semibold text-[#f7d46d] bg-[#1f1b14]/60 border border-[#d3a548]/30 hover:bg-[#1f1b14] hover:border-[#d3a548]/60 transition-colors cursor-pointer",
              collapsed && "justify-center px-2"
            )}
            title="Configurações e Personalizar Barra Lateral"
          >
            <Settings className="h-4 w-4 shrink-0 text-[#d3a548]" />
            {!collapsed && <span className="truncate">Personalizar Menu</span>}
          </Link>
        )}
        <button
          onClick={() => setCollapsed(!collapsed)}
          className={cn(
            "flex w-full items-center gap-3 rounded-sm px-3 py-2 text-xs font-medium text-[#8a9092] hover:bg-white/[0.04] hover:text-[#f1ede5] transition-colors cursor-pointer",
            collapsed && "justify-center"
          )}
          aria-label={collapsed ? "Expandir barra lateral" : "Recolher barra lateral"}
        >
          {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
          {!collapsed && <span>Recolher</span>}
        </button>
      </div>
    </aside>
  );
}
