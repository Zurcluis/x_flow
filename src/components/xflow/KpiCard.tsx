import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  FileText,
  AlertTriangle,
  Package,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface BaseKpiCardProps {
  title: string;
  value: number | string;
  label?: string;
  linkText: string;
  href: string;
  className?: string;
  isDanger?: boolean;
}

export function KpiCard({
  title,
  value,
  label,
  linkText,
  href,
  className,
  isDanger = false,
  children,
}: BaseKpiCardProps & { children?: React.ReactNode }) {
  return (
    <Card
      className={cn(
        "flex flex-col justify-between p-5 bg-[#101314] border border-white/[0.08] hover:border-white/15 transition-all duration-200 group relative min-h-[148px]",
        className
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col">
          <span className="text-xs font-medium text-[#a9adae] tracking-wide">
            {title}
          </span>
          <div className="flex items-baseline gap-2 mt-2">
            <span
              className={cn(
                "text-3xl lg:text-4xl font-bold tracking-tight tabular-nums",
                isDanger ? "text-[#f05a50]" : "text-[#f1ede5]"
              )}
            >
              {value}
            </span>
            {label && (
              <span
                className={cn(
                  "text-xs font-medium",
                  isDanger ? "text-[#f05a50]/80" : "text-[#8a9092]"
                )}
              >
                {label}
              </span>
            )}
          </div>
        </div>

        {/* Visual Graphic Element */}
        <div className="shrink-0">{children}</div>
      </div>

      {/* Bottom Link */}
      <Link
        href={href}
        className="inline-flex items-center gap-1 text-xs font-medium text-[#a9adae] hover:text-[#f1ede5] transition-colors mt-3 pt-2 border-t border-white/[0.03] group-hover:underline"
      >
        <span>{linkText}</span>
        <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
      </Link>
    </Card>
  );
}

/* Specific Graphic Components for the KPI Cards */

export function VehicleRenderSilhouette() {
  return (
    <svg
      viewBox="0 0 160 64"
      className="w-28 h-12 text-[#d3a548]"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Viaturas na Oficina"
    >
      {/* Sombra no chão */}
      <ellipse cx="80" cy="54" rx="64" ry="2.5" fill="#d3a548" fillOpacity="0.12" />
      {/* Carroçaria GT / Coupé */}
      <path
        d="M16 44 L14 39 C14 36 18 33 27 32 L50 28 C58 20 71 15 88 15 C103 15 115 21 124 29 L140 32 C145 33 147 36 147 40 L145 45 L133 45 A12 12 0 0 0 109 45 L51 45 A12 12 0 0 0 27 45 Z"
        fill="currentColor"
        fillOpacity="0.12"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Vidros laterais */}
      <path
        d="M55 28 C62 21 73 18 87 18 C99 18 109 22 117 28 L55 28 Z"
        fill="#080a0b"
        fillOpacity="0.7"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <line x1="86" y1="18" x2="84" y2="28" stroke="currentColor" strokeWidth="1" opacity="0.6" />
      {/* Farol e farolim */}
      <path d="M136 33 L145 35" stroke="#f7d46d" strokeWidth="2" strokeLinecap="round" />
      <path d="M15 35 L21 34" stroke="#f05a50" strokeWidth="1.8" strokeLinecap="round" opacity="0.8" />
      {/* Rodas e jantes */}
      <circle cx="39" cy="45" r="9.5" fill="#080a0b" stroke="currentColor" strokeWidth="2" />
      <circle cx="39" cy="45" r="4" stroke="currentColor" strokeWidth="1.2" opacity="0.8" />
      <circle cx="121" cy="45" r="9.5" fill="#080a0b" stroke="currentColor" strokeWidth="2" />
      <circle cx="121" cy="45" r="4" stroke="currentColor" strokeWidth="1.2" opacity="0.8" />
    </svg>
  );
}

export function CoveredCarSilhouette() {
  return (
    <svg
      viewBox="0 0 160 64"
      className="w-28 h-12 text-[#8cc78f]"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Prontas para Entrega"
    >
      {/* Sombra no chão */}
      <ellipse cx="80" cy="54" rx="64" ry="2.5" fill="#68a46b" fillOpacity="0.14" />
      {/* Capa protetora sobre silhueta GT */}
      <path
        d="M14 48 C14 38 20 31 32 29 L51 26 C60 17 73 13 90 13 C106 13 118 19 127 28 L140 31 C146 33 148 39 148 48 Z"
        fill="currentColor"
        fillOpacity="0.12"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Vincos subtis da capa de entrega */}
      <path
        d="M32 34 C56 31 104 31 132 35"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeDasharray="3 3"
        opacity="0.7"
      />
      <path
        d="M10 48 L152 48"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.55"
      />
    </svg>
  );
}

export function CapacityRing({ percentage }: { percentage: number }) {
  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (percentage / 100) * circumference;

  return (
    <div className="relative flex items-center justify-center w-14 h-14">
      <svg className="w-14 h-14 -rotate-90" viewBox="0 0 54 54">
        <circle
          cx="27"
          cy="27"
          r={radius}
          fill="none"
          stroke="#1b2021"
          strokeWidth="4.5"
        />
        <circle
          cx="27"
          cy="27"
          r={radius}
          fill="none"
          stroke="url(#cap-gold)"
          strokeWidth="4.5"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
        />
        <defs>
          <linearGradient id="cap-gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f7d46d" />
            <stop offset="100%" stopColor="#d3a548" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}

export function PendingQuotesIcon() {
  return (
    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#6e93b5]/12 border border-[#6e93b5]/25 text-[#9ec0df] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
      <FileText className="h-5 w-5 stroke-[1.75]" />
    </div>
  );
}

export function StockDangerIcon({ healthy = false }: { healthy?: boolean }) {
  if (healthy) {
    return (
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#68a46b]/12 border border-[#68a46b]/25 text-[#8cc78f] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
        <Package className="h-5 w-5 stroke-[1.75]" />
      </div>
    );
  }
  return (
    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#f05a50]/12 border border-[#f05a50]/25 text-[#f05a50] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
      <AlertTriangle className="h-5 w-5 stroke-[1.75]" />
    </div>
  );
}
