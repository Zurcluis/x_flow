"use client";

import React, { useState } from "react";
import { Check, Clock, Droplets, Layers, Sparkles } from "lucide-react";
import {
  getPanelLayout,
  type CarShape,
  type PanelDef,
} from "@/domains/timebook/panels";
import type { PanelProgress, PanelTrackingStatus } from "@/domains/timebook/types";
import { formatMinutes } from "@/components/xflow/timebook/format";

interface VehiclePanelDiagramProps {
  bodyType: string;
  panels: PanelProgress[];
  selectedPanelCode: string;
  onSelectPanel: (panelCode: string) => void;
}

interface ShapeStyle {
  fill: string;
  stroke: string;
  strokeWidth: number;
}

function getPanelStyle(
  status: PanelTrackingStatus,
  isSelected: boolean,
  isRunning: boolean
): ShapeStyle {
  if (isSelected) {
    return {
      fill:
        status === "completed"
          ? "rgba(104, 164, 107, 0.34)"
          : isRunning || status === "in_progress"
            ? "rgba(211, 165, 72, 0.32)"
            : "rgba(247, 212, 109, 0.22)",
      stroke: "#f7d46d",
      strokeWidth: 2.4,
    };
  }
  if (status === "completed") {
    return {
      fill: "rgba(104, 164, 107, 0.22)",
      stroke: "#68a46b",
      strokeWidth: 1.5,
    };
  }
  if (isRunning || status === "in_progress") {
    return {
      fill: "rgba(211, 165, 72, 0.2)",
      stroke: "#d3a548",
      strokeWidth: 1.6,
    };
  }
  return {
    fill: "#161b1d",
    stroke: "rgba(255, 255, 255, 0.18)",
    strokeWidth: 1.2,
  };
}

function roundedRect(x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2);
  return `M ${x + radius},${y} h ${w - radius * 2} a ${radius},${radius} 0 0 1 ${radius},${radius} v ${h - radius * 2} a ${radius},${radius} 0 0 1 ${-radius},${radius} h ${-(w - radius * 2)} a ${radius},${radius} 0 0 1 ${-radius},${-radius} v ${-(h - radius * 2)} a ${radius},${radius} 0 0 1 ${radius},${-radius} Z`;
}

function DiagramDefs() {
  return (
    <defs>
      <pattern id="vp-grid" width="18" height="18" patternUnits="userSpaceOnUse">
        <path d="M 18 0 L 0 0 0 18" fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="1" />
      </pattern>
      <linearGradient id="vp-body" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#20272b" />
        <stop offset="48%" stopColor="#12171a" />
        <stop offset="100%" stopColor="#090c0d" />
      </linearGradient>
      <linearGradient id="vp-sheen" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="rgba(255,255,255,0.09)" />
        <stop offset="55%" stopColor="rgba(255,255,255,0.015)" />
        <stop offset="100%" stopColor="rgba(0,0,0,0.12)" />
      </linearGradient>
      <linearGradient id="vp-glass" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#20323d" />
        <stop offset="100%" stopColor="#0a1116" />
      </linearGradient>
      <radialGradient id="vp-vignette" cx="50%" cy="42%" r="62%">
        <stop offset="0%" stopColor="rgba(255,255,255,0.03)" />
        <stop offset="100%" stopColor="rgba(0,0,0,0)" />
      </radialGradient>
      <filter id="vp-glow" x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="4.5" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
      <filter id="vp-shadow" x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow dx="0" dy="5" stdDeviation="7" floodColor="#000000" floodOpacity="0.5" />
      </filter>
    </defs>
  );
}

function DiagramBackdrop({ width, height }: { width: number; height: number }) {
  return (
    <>
      <rect width={width} height={height} fill="url(#vp-grid)" opacity="0.7" />
      <rect width={width} height={height} fill="url(#vp-vignette)" />
    </>
  );
}

function Wheel({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill="#050708" stroke="rgba(255,255,255,0.16)" strokeWidth="1.6" />
      <circle cx={cx} cy={cy} r={r * 0.58} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
      <circle cx={cx} cy={cy} r={r * 0.18} fill="#0e1315" stroke="rgba(255,255,255,0.2)" strokeWidth="1" />
    </g>
  );
}

function DirectionArrow({
  x,
  y,
  label,
  down = false,
}: {
  x: number;
  y: number;
  label: string;
  down?: boolean;
}) {
  return (
    <g className="pointer-events-none select-none">
      <path
        d={down ? "M -5,-4 L 0,1 L 5,-4" : "M -5,1 L 0,-4 L 5,1"}
        transform={`translate(${x} ${y})`}
        fill="none"
        stroke="rgba(255,255,255,0.4)"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <text
        x={x}
        y={down ? y - 9 : y + 14}
        textAnchor="middle"
        className="fill-[#8a9092] text-[9px] font-semibold uppercase tracking-[0.18em]"
      >
        {label}
      </text>
    </g>
  );
}

interface PanelHitAreaProps {
  panel: PanelDef;
  progress?: PanelProgress;
  selected: boolean;
  onSelect: (code: string) => void;
  d: string;
  labelX?: number;
  labelY?: number;
  shortLabel?: string;
}

function PanelPath({
  panel,
  progress,
  selected,
  onSelect,
  d,
  labelX,
  labelY,
  shortLabel,
}: PanelHitAreaProps) {
  const status: PanelTrackingStatus = progress?.status ?? "pending";
  const isRunning = Boolean(progress?.runningEntryId);
  const style = getPanelStyle(status, selected, isRunning);
  const minutes = progress?.totalMinutes ?? 0;

  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={`${panel.label}${minutes > 0 ? ` — ${formatMinutes(minutes)}` : ""}`}
      aria-pressed={selected}
      onClick={() => onSelect(panel.code)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(panel.code);
        }
      }}
      className="group cursor-pointer outline-none focus-visible:brightness-150"
    >
      {selected && (
        <path
          d={d}
          fill="none"
          stroke="#f7d46d"
          strokeWidth={5}
          opacity={0.32}
          filter="url(#vp-glow)"
          className="pointer-events-none"
        />
      )}
      <path
        d={d}
        fill={style.fill}
        stroke={style.stroke}
        strokeWidth={style.strokeWidth}
        strokeLinejoin="round"
        strokeLinecap="round"
        className="transition-all duration-150 group-hover:brightness-125 group-focus-visible:stroke-[#f7d46d]"
      />
      <path
        d={d}
        fill="url(#vp-sheen)"
        className="pointer-events-none opacity-70 transition-opacity duration-150 group-hover:opacity-100"
      />
      {labelX !== undefined && labelY !== undefined && shortLabel && (
        <text
          x={labelX}
          y={labelY}
          textAnchor="middle"
          dominantBaseline="central"
          stroke="#050606"
          strokeWidth={3}
          strokeLinejoin="round"
          style={{ paintOrder: "stroke" }}
          className="pointer-events-none select-none fill-[#f1ede5] text-[10px] font-semibold tracking-tight"
        >
          {shortLabel}
        </text>
      )}
      {labelX !== undefined && labelY !== undefined && minutes > 0 && (
        <text
          x={labelX}
          y={labelY + (shortLabel ? 13 : 0)}
          textAnchor="middle"
          dominantBaseline="central"
          stroke="#050606"
          strokeWidth={3}
          strokeLinejoin="round"
          style={{ paintOrder: "stroke" }}
          className="pointer-events-none select-none fill-[#f7d46d] font-mono text-[9px] font-bold"
        >
          {formatMinutes(minutes)}
        </text>
      )}
      {isRunning && labelX !== undefined && labelY !== undefined && (
        <g className="pointer-events-none">
          <circle
            cx={labelX + (shortLabel ? 28 : 15)}
            cy={labelY - 9}
            r={7}
            fill="#f05a50"
            opacity={0.22}
            className="animate-pulse"
          />
          <circle
            cx={labelX + (shortLabel ? 28 : 15)}
            cy={labelY - 9}
            r={3.4}
            fill="#f05a50"
          />
        </g>
      )}
    </g>
  );
}

function CarExplodedSvg({
  carShape,
  progressMap,
  selectedPanelCode,
  onSelectPanel,
  panelByCode,
}: {
  carShape: CarShape;
  progressMap: Map<string, PanelProgress>;
  selectedPanelCode: string;
  onSelectPanel: (code: string) => void;
  panelByCode: Map<string, PanelDef>;
}) {
  const hasRearDoor = carShape === "sedan" || carShape === "hatch";
  const hasRoof = carShape !== "cabrio";
  const rearDeckCode = carShape === "hatch" ? "tailgate" : "trunk";

  const renderPart = (
    code: string,
    d: string,
    labelX?: number,
    labelY?: number,
    shortLabel?: string
  ) => {
    const panel = panelByCode.get(code);
    if (!panel) return null;
    return (
      <PanelPath
        key={code}
        panel={panel}
        progress={progressMap.get(code)}
        selected={selectedPanelCode === code}
        onSelect={onSelectPanel}
        d={d}
        labelX={labelX}
        labelY={labelY}
        shortLabel={shortLabel}
      />
    );
  };

  return (
    <svg
      viewBox="0 0 420 560"
      className="mx-auto w-full max-w-[380px] select-none"
      role="img"
      aria-label="Diagrama interativo de peças do veículo"
    >
      <DiagramDefs />
      <DiagramBackdrop width={420} height={560} />
      <g className="pointer-events-none">
        <rect
          x={126}
          y={34}
          width={168}
          height={492}
          rx={42}
          fill="url(#vp-body)"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth={1.2}
          filter="url(#vp-shadow)"
        />
        <rect
          x={136}
          y={92}
          width={148}
          height={398}
          rx={26}
          fill="none"
          stroke="rgba(255,255,255,0.055)"
          strokeWidth={1}
          strokeDasharray="6 7"
        />
        <line x1={136} y1={190} x2={136} y2={394} stroke="rgba(255,255,255,0.09)" strokeWidth={1} strokeDasharray="4 6" />
        <line x1={284} y1={190} x2={284} y2={394} stroke="rgba(255,255,255,0.09)" strokeWidth={1} strokeDasharray="4 6" />
      </g>
      {/* Centro do veículo: Para-choques dianteiro -> Capô -> Para-brisas -> Tejadilho -> Mala -> Para-choques traseiro */}
      {renderPart(
        "front_bumper",
        "M 136,44 Q 210,18 284,44 L 274,78 Q 210,64 146,78 Z",
        210,
        52,
        "P-choques Fr."
      )}
      {renderPart(
        "hood",
        "M 146,84 Q 210,72 274,84 L 266,184 Q 210,176 154,184 Z",
        210,
        130,
        "Capô"
      )}

      {/* Para-brisas (decorativo, não selecionável) */}
      <path
        d="M 156,190 Q 210,182 264,190 L 258,236 Q 210,230 162,236 Z"
        fill="#0b0d0e"
        stroke="rgba(255,255,255,0.08)"
        strokeWidth="1"
      />
      <text
        x="210"
        y="214"
        textAnchor="middle"
        className="pointer-events-none fill-[#8a9092]/60 text-[9px] uppercase tracking-widest"
      >
        Para-brisas
      </text>

      {/* Tejadilho (ou habitáculo aberto em cabrio) */}
      {hasRoof ? (
        renderPart(
          "roof",
          carShape === "hatch"
            ? "M 162,242 L 258,242 L 256,392 L 164,392 Z"
            : "M 162,242 L 258,242 L 254,352 L 166,352 Z",
          210,
          carShape === "hatch" ? 314 : 296,
          "Tejadilho"
        )
      ) : (
        <path
          d="M 162,242 L 258,242 L 254,352 L 166,352 Z"
          fill="#0b0d0e"
          stroke="rgba(255,255,255,0.08)"
          strokeDasharray="4 3"
          strokeWidth="1"
        />
      )}

      {/* Óculo traseiro */}
      <path
        d={
          carShape === "hatch"
            ? "M 164,398 L 256,398 L 262,434 Q 210,440 158,434 Z"
            : "M 166,358 L 254,358 L 260,398 Q 210,404 160,398 Z"
        }
        fill="#0b0d0e"
        stroke="rgba(255,255,255,0.08)"
        strokeWidth="1"
      />

      {/* Mala / Porta da bagageira */}
      {renderPart(
        rearDeckCode,
        carShape === "hatch"
          ? "M 154,440 Q 210,446 266,440 L 270,478 Q 210,488 150,478 Z"
          : "M 156,404 Q 210,410 264,404 L 270,476 Q 210,486 150,476 Z",
        210,
        carShape === "hatch" ? 458 : 440,
        carShape === "hatch" ? "Bagageira" : "Mala"
      )}

      {/* Para-choques traseiro */}
      {renderPart(
        "rear_bumper",
        "M 146,484 Q 210,494 274,484 L 284,518 Q 210,540 136,518 Z",
        210,
        508,
        "P-choques Tr."
      )}

      {/* LADO ESQUERDO (Esquerda do diagrama = lado esquerdo do condutor visto de cima) */}
      {renderPart(
        "fender_front_left",
        "M 96,92 L 138,88 L 138,184 L 96,184 Z",
        117,
        136,
        "G-lamas E"
      )}
      {renderPart(
        "mirror_left",
        "M 66,188 L 94,188 L 94,218 L 66,214 Z",
        80,
        203,
        "Esp. E"
      )}
      {renderPart(
        "roof_arch_left",
        "M 136,190 L 154,190 L 154,394 L 136,394 Z",
        145,
        292
      )}
      {hasRearDoor ? (
        <>
          {renderPart(
            "door_front_left",
            "M 96,190 L 132,190 L 132,290 L 96,290 Z",
            114,
            240,
            "Porta Fr. E"
          )}
          {renderPart(
            "door_rear_left",
            "M 96,296 L 132,296 L 132,394 L 96,394 Z",
            114,
            345,
            "Porta Tr. E"
          )}
        </>
      ) : (
        renderPart(
          "door_front_left",
          "M 96,190 L 132,190 L 132,348 L 96,348 Z",
          114,
          269,
          "Porta E"
        )
      )}
      {renderPart(
        "quarter_left",
        hasRearDoor
          ? "M 96,400 L 138,400 L 138,476 L 96,472 Z"
          : "M 96,354 L 138,354 L 138,476 L 96,472 Z",
        117,
        hasRearDoor ? 438 : 415,
        "Lateral Tr. E"
      )}
      {renderPart(
        "rocker_left",
        "M 56,226 L 88,226 L 88,394 L 56,394 Z",
        72,
        310,
        "Emb. E"
      )}

      {/* LADO DIREITO */}
      {renderPart(
        "fender_front_right",
        "M 282,88 L 324,92 L 324,184 L 282,184 Z",
        303,
        136,
        "G-lamas D"
      )}
      {renderPart(
        "mirror_right",
        "M 326,188 L 354,188 L 354,214 L 326,218 Z",
        340,
        203,
        "Esp. D"
      )}
      {renderPart(
        "roof_arch_right",
        "M 266,190 L 284,190 L 284,394 L 266,394 Z",
        275,
        292
      )}
      {hasRearDoor ? (
        <>
          {renderPart(
            "door_front_right",
            "M 288,190 L 324,190 L 324,290 L 288,290 Z",
            306,
            240,
            "Porta Fr. D"
          )}
          {renderPart(
            "door_rear_right",
            "M 288,296 L 324,296 L 324,394 L 288,394 Z",
            306,
            345,
            "Porta Tr. D"
          )}
        </>
      ) : (
        renderPart(
          "door_front_right",
          "M 288,190 L 324,190 L 324,348 L 288,348 Z",
          306,
          269,
          "Porta D"
        )
      )}
      {renderPart(
        "quarter_right",
        hasRearDoor
          ? "M 282,400 L 324,400 L 324,472 L 282,476 Z"
          : "M 282,354 L 324,354 L 324,472 L 282,476 Z",
        303,
        hasRearDoor ? 438 : 415,
        "Lateral Tr. D"
      )}
      {renderPart(
        "rocker_right",
        "M 332,226 L 364,226 L 364,394 L 332,394 Z",
        348,
        310,
        "Emb. D"
      )}

      {/* Etiquetas de orientação */}
      <DirectionArrow x={210} y={14} label="Frente" />
      <DirectionArrow x={210} y={548} label="Traseira" down />
      <text x="26" y="290" textAnchor="middle" className="fill-[#8a9092] text-[9px] font-semibold uppercase tracking-[0.16em]">
        Esq.
      </text>
      <text x="394" y="290" textAnchor="middle" className="fill-[#8a9092] text-[9px] font-semibold uppercase tracking-[0.16em]">
        Dir.
      </text>
    </svg>
  );
}

function MotorcycleSvg({
  progressMap,
  selectedPanelCode,
  onSelectPanel,
  panelByCode,
}: {
  progressMap: Map<string, PanelProgress>;
  selectedPanelCode: string;
  onSelectPanel: (code: string) => void;
  panelByCode: Map<string, PanelDef>;
}) {
  const renderPart = (
    code: string,
    d: string,
    labelX: number,
    labelY: number,
    shortLabel: string
  ) => {
    const panel = panelByCode.get(code);
    if (!panel) return null;
    return (
      <PanelPath
        key={code}
        panel={panel}
        progress={progressMap.get(code)}
        selected={selectedPanelCode === code}
        onSelect={onSelectPanel}
        d={d}
        labelX={labelX}
        labelY={labelY}
        shortLabel={shortLabel}
      />
    );
  };

  return (
    <svg
      viewBox="0 0 360 440"
      className="mx-auto w-full max-w-[340px] select-none"
      role="img"
      aria-label="Diagrama interativo de peças da mota"
    >
      <DiagramDefs />
      <DiagramBackdrop width={360} height={440} />
      <g className="pointer-events-none">
        <Wheel cx={180} cy={78} r={30} />
        <Wheel cx={180} cy={386} r={32} />
        <line x1={180} y1={112} x2={180} y2={352} stroke="rgba(255,255,255,0.07)" strokeWidth={6} strokeLinecap="round" />
      </g>
      {renderPart(
        "front_fender",
        "M 148,36 Q 180,22 212,36 L 206,72 L 154,72 Z",
        180,
        52,
        "G-lamas Fr."
      )}
      {renderPart(
        "fairing_front",
        "M 136,80 Q 180,68 224,80 L 216,136 L 144,136 Z",
        180,
        108,
        "Carenagem Fr."
      )}
      {renderPart(
        "fuel_tank",
        "M 142,144 L 218,144 L 212,226 L 148,226 Z",
        180,
        185,
        "Depósito"
      )}
      {renderPart(
        "belly_pan",
        "M 152,234 L 208,234 L 202,284 L 158,284 Z",
        180,
        259,
        "Quilha"
      )}
      {renderPart(
        "tail",
        "M 148,292 L 212,292 L 200,362 L 160,362 Z",
        180,
        326,
        "Cauda"
      )}
      {renderPart(
        "rear_fender",
        "M 156,370 L 204,370 L 198,406 L 162,406 Z",
        180,
        388,
        "G-lamas Tr."
      )}

      {renderPart(
        "fairing_left",
        "M 56,118 L 128,118 L 128,210 L 56,210 Z",
        92,
        164,
        "Caren. Esq."
      )}
      {renderPart(
        "side_cover_left",
        "M 56,222 L 128,222 L 128,314 L 56,314 Z",
        92,
        268,
        "Tampa Esq."
      )}
      {renderPart(
        "fairing_right",
        "M 232,118 L 304,118 L 304,210 L 232,210 Z",
        268,
        164,
        "Caren. Dir."
      )}
      {renderPart(
        "side_cover_right",
        "M 232,222 L 304,222 L 304,314 L 232,314 Z",
        268,
        268,
        "Tampa Dir."
      )}
    </svg>
  );
}

function ChromeDeleteSvg({
  progressMap,
  selectedPanelCode,
  onSelectPanel,
  panelByCode,
}: {
  progressMap: Map<string, PanelProgress>;
  selectedPanelCode: string;
  onSelectPanel: (code: string) => void;
  panelByCode: Map<string, PanelDef>;
}) {
  const renderPart = (
    code: string,
    d: string,
    labelX: number,
    labelY: number,
    shortLabel: string
  ) => {
    const panel = panelByCode.get(code);
    if (!panel) return null;
    return (
      <PanelPath
        key={code}
        panel={panel}
        progress={progressMap.get(code)}
        selected={selectedPanelCode === code}
        onSelect={onSelectPanel}
        d={d}
        labelX={labelX}
        labelY={labelY}
        shortLabel={shortLabel}
      />
    );
  };

  return (
    <svg
      viewBox="0 0 440 400"
      className="mx-auto w-full max-w-[420px] select-none"
      role="img"
      aria-label="Diagrama visual de Chrome Delete"
    >
      <DiagramDefs />
      <DiagramBackdrop width={440} height={400} />

      <g className="pointer-events-none">
        <path
          d="M 40,196 L 54,156 Q 64,132 96,126 L 150,120 L 170,96 Q 186,84 214,82 L 300,82 Q 338,86 362,112 L 414,146 Q 434,156 436,182 L 436,204 L 40,204 Z"
          fill="url(#vp-body)"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="1.3"
          filter="url(#vp-shadow)"
        />
        <path
          d="M 152,120 L 172,96 Q 184,84 208,82 L 236,82 L 236,120 Z"
          fill="url(#vp-glass)"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="1"
        />
        <path
          d="M 246,82 L 300,82 Q 334,86 356,110 L 368,124 L 246,124 Z"
          fill="url(#vp-glass)"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="1"
        />
        <line x1="240" y1="124" x2="240" y2="200" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <line x1="318" y1="124" x2="318" y2="200" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <rect x="42" y="150" width="18" height="10" rx="4" fill="#f7e2a8" opacity="0.6" />
        <rect x="414" y="150" width="16" height="10" rx="4" fill="#f05a50" opacity="0.55" />
      </g>
      <g className="pointer-events-none">
        <Wheel cx={104} cy={206} r={28} />
        <Wheel cx={350} cy={206} r={28} />
      </g>

      {renderPart("chrome_roof_rails", roundedRect(184, 62, 120, 16, 8), 244, 70, "Barras tejadilho")}
      {renderPart("chrome_window_trim", roundedRect(150, 128, 216, 16, 8), 258, 136, "Frisos janelas")}
      {renderPart(
        "chrome_door_handles",
        `${roundedRect(176, 154, 34, 12, 6)} ${roundedRect(272, 154, 34, 12, 6)}`,
        241,
        160,
        "Puxadores"
      )}
      {renderPart("chrome_rockers", roundedRect(136, 192, 196, 14, 7), 234, 199, "Embaladeiras")}

      <text x="110" y="252" textAnchor="middle" className="fill-[#8a9092] text-[9px] font-semibold uppercase tracking-[0.18em]">
        Frente
      </text>
      <text x="330" y="252" textAnchor="middle" className="fill-[#8a9092] text-[9px] font-semibold uppercase tracking-[0.18em]">
        Traseira
      </text>
      <g className="pointer-events-none">
        <line x1="110" y1="256" x2="70" y2="224" stroke="rgba(255,255,255,0.12)" strokeWidth="1" strokeDasharray="3 4" />
        <line x1="330" y1="256" x2="398" y2="224" stroke="rgba(255,255,255,0.12)" strokeWidth="1" strokeDasharray="3 4" />
      </g>

      {renderPart("chrome_grille", roundedRect(24, 262, 172, 54, 10), 110, 289, "Grelha")}
      {renderPart("chrome_front_bumper", roundedRect(24, 324, 172, 44, 10), 110, 346, "P-choques fr.")}
      {renderPart("chrome_emblems_trim", roundedRect(244, 262, 172, 54, 10), 330, 289, "Emblemas")}
      {renderPart("chrome_rear_bumper", roundedRect(244, 324, 172, 44, 10), 330, 346, "P-choques tr.")}

      <g className="pointer-events-none">
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={`grille-${i}`}>
            <line x1={48 + i * 32} y1={266} x2={48 + i * 32} y2={281} stroke="rgba(255,255,255,0.14)" strokeWidth="2" />
            <line x1={48 + i * 32} y1={297} x2={48 + i * 32} y2={310} stroke="rgba(255,255,255,0.14)" strokeWidth="2" />
          </g>
        ))}
        <line x1="252" y1="330" x2="408" y2="330" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <circle cx="330" cy="270" r="7" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1.4" />
      </g>
    </svg>
  );
}

function ExteriorDetailsSvg({
  progressMap,
  selectedPanelCode,
  onSelectPanel,
  panelByCode,
}: {
  progressMap: Map<string, PanelProgress>;
  selectedPanelCode: string;
  onSelectPanel: (code: string) => void;
  panelByCode: Map<string, PanelDef>;
}) {
  const renderPart = (
    code: string,
    d: string,
    labelX: number,
    labelY: number,
    shortLabel: string
  ) => {
    const panel = panelByCode.get(code);
    if (!panel) return null;
    return (
      <PanelPath
        key={code}
        panel={panel}
        progress={progressMap.get(code)}
        selected={selectedPanelCode === code}
        onSelect={onSelectPanel}
        d={d}
        labelX={labelX}
        labelY={labelY}
        shortLabel={shortLabel}
      />
    );
  };

  return (
    <svg
      viewBox="0 0 460 380"
      className="mx-auto w-full max-w-[440px] select-none"
      role="img"
      aria-label="Diagrama visual de Detalhes Exteriores"
    >
      <DiagramDefs />
      <DiagramBackdrop width={460} height={380} />

      <g className="pointer-events-none">
        <rect
          x={150}
          y={28}
          width={160}
          height={324}
          rx={44}
          fill="url(#vp-body)"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth={1.3}
          filter="url(#vp-shadow)"
        />
        <path
          d="M 174,86 L 286,86 L 296,122 L 164,122 Z"
          fill="url(#vp-glass)"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth={1}
        />
        <rect x={168} y={130} width={124} height={106} rx={16} fill="#111619" stroke="rgba(255,255,255,0.1)" />
        <path
          d="M 164,244 L 296,244 L 288,278 L 172,278 Z"
          fill="url(#vp-glass)"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth={1}
        />
        <line x1={230} y1={58} x2={230} y2={332} stroke="rgba(255,255,255,0.06)" strokeDasharray="5 7" />
        <rect x={140} y={150} width={16} height={38} rx={8} fill="#07090a" stroke="rgba(255,255,255,0.14)" />
        <rect x={304} y={150} width={16} height={38} rx={8} fill="#07090a" stroke="rgba(255,255,255,0.14)" />
        <rect x={140} y={250} width={16} height={38} rx={8} fill="#07090a" stroke="rgba(255,255,255,0.14)" />
        <rect x={304} y={250} width={16} height={38} rx={8} fill="#07090a" stroke="rgba(255,255,255,0.14)" />
        <rect x={134} y={120} width={20} height={10} rx={4} fill="#161b1d" stroke="rgba(255,255,255,0.16)" />
        <rect x={306} y={120} width={20} height={10} rx={4} fill="#161b1d" stroke="rgba(255,255,255,0.16)" />
        <rect x={168} y={34} width={26} height={8} rx={4} fill="#f7e2a8" opacity={0.5} />
        <rect x={266} y={34} width={26} height={8} rx={4} fill="#f7e2a8" opacity={0.5} />
        <rect x={172} y={334} width={30} height={7} rx={3} fill="#f05a50" opacity={0.45} />
        <rect x={258} y={334} width={30} height={7} rx={3} fill="#f05a50" opacity={0.45} />
      </g>

      <g className="pointer-events-none">
        <line x1={140} y1={77} x2={150} y2={92} stroke="rgba(255,255,255,0.14)" strokeWidth={1} strokeDasharray="3 4" />
        <line x1={140} y1={160} x2={150} y2={160} stroke="rgba(255,255,255,0.14)" strokeWidth={1} strokeDasharray="3 4" />
        <line x1={140} y1={243} x2={150} y2={252} stroke="rgba(255,255,255,0.14)" strokeWidth={1} strokeDasharray="3 4" />
        <line x1={320} y1={77} x2={310} y2={92} stroke="rgba(255,255,255,0.14)" strokeWidth={1} strokeDasharray="3 4" />
        <line x1={320} y1={160} x2={310} y2={160} stroke="rgba(255,255,255,0.14)" strokeWidth={1} strokeDasharray="3 4" />
        <line x1={320} y1={243} x2={310} y2={252} stroke="rgba(255,255,255,0.14)" strokeWidth={1} strokeDasharray="3 4" />
      </g>

      <text x="78" y="24" textAnchor="middle" className="fill-[#8a9092] text-[9px] font-semibold uppercase tracking-[0.18em]">
        Esquerda
      </text>
      <text x="382" y="24" textAnchor="middle" className="fill-[#8a9092] text-[9px] font-semibold uppercase tracking-[0.18em]">
        Direita
      </text>

      {renderPart("door_handles_left", roundedRect(16, 46, 124, 62, 12), 78, 77, "Puxadores E")}
      {renderPart("pillars_left", roundedRect(16, 122, 124, 76, 12), 78, 160, "Pilares E")}
      {renderPart("door_sills_left", roundedRect(16, 212, 124, 62, 12), 78, 243, "Soleiras E")}
      {renderPart("door_handles_right", roundedRect(320, 46, 124, 62, 12), 382, 77, "Puxadores D")}
      {renderPart("pillars_right", roundedRect(320, 122, 124, 76, 12), 382, 160, "Pilares D")}
      {renderPart("door_sills_right", roundedRect(320, 212, 124, 62, 12), 382, 243, "Soleiras D")}
    </svg>
  );
}

function InteriorSvg({
  progressMap,
  selectedPanelCode,
  onSelectPanel,
  panelByCode,
}: {
  progressMap: Map<string, PanelProgress>;
  selectedPanelCode: string;
  onSelectPanel: (code: string) => void;
  panelByCode: Map<string, PanelDef>;
}) {
  const renderPart = (
    code: string,
    d: string,
    labelX: number,
    labelY: number,
    shortLabel: string,
    keySuffix = ""
  ) => {
    const panel = panelByCode.get(code);
    if (!panel) return null;
    return (
      <PanelPath
        key={`${code}${keySuffix}`}
        panel={panel}
        progress={progressMap.get(code)}
        selected={selectedPanelCode === code}
        onSelect={onSelectPanel}
        d={d}
        labelX={labelX}
        labelY={labelY}
        shortLabel={shortLabel}
      />
    );
  };

  return (
    <svg
      viewBox="0 0 460 380"
      className="mx-auto w-full max-w-[440px] select-none"
      role="img"
      aria-label="Diagrama visual do Interior (PPF / Black Piano)"
    >
      <DiagramDefs />
      <DiagramBackdrop width={460} height={380} />

      <g className="pointer-events-none">
        <path
          d="M 92,44 Q 230,8 368,44 L 354,80 Q 230,52 106,80 Z"
          fill="url(#vp-glass)"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth={1}
        />
        <path
          d="M 48,74 Q 230,34 412,74 L 420,204 Q 230,190 40,204 Z"
          fill="url(#vp-body)"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth={1.3}
          filter="url(#vp-shadow)"
        />
        <line x1={230} y1={80} x2={230} y2={200} stroke="rgba(255,255,255,0.06)" strokeDasharray="5 7" />
        <circle cx={120} cy={150} r={42} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth={9} />
        <circle cx={120} cy={150} r={14} fill="#14191b" stroke="rgba(255,255,255,0.18)" strokeWidth={1.2} />
        <line x1={120} y1={136} x2={120} y2={108} stroke="rgba(255,255,255,0.2)" strokeWidth={4} strokeLinecap="round" />
        <line x1={108} y1={156} x2={82} y2={170} stroke="rgba(255,255,255,0.2)" strokeWidth={4} strokeLinecap="round" />
        <line x1={132} y1={156} x2={158} y2={170} stroke="rgba(255,255,255,0.2)" strokeWidth={4} strokeLinecap="round" />
      </g>

      {renderPart("interior_screen_ppf", roundedRect(196, 52, 152, 54, 12), 272, 79, "Ecrã / Display")}
      {renderPart("interior_dashboard_trim", roundedRect(168, 118, 208, 34, 10), 272, 135, "Frisos tablier")}
      {renderPart("interior_console", roundedRect(212, 164, 112, 72, 14), 268, 200, "Consola central")}
      {renderPart("interior_piano_black", roundedRect(212, 248, 112, 58, 12), 268, 277, "Black Piano")}
      {renderPart("interior_door_trims", roundedRect(24, 200, 118, 120, 14), 83, 260, "Frisos porta E", "-left")}
      {renderPart("interior_door_trims", roundedRect(318, 200, 118, 120, 14), 377, 260, "Frisos porta D", "-right")}
    </svg>
  );
}

type DiagramTab = "body" | "chrome_delete" | "exterior_details" | "interior";

const DIAGRAM_TABS: ReadonlyArray<{ id: DiagramTab; label: string }> = [
  { id: "body", label: "Carroçaria" },
  { id: "chrome_delete", label: "Chrome Delete" },
  { id: "exterior_details", label: "Detalhes Ext." },
  { id: "interior", label: "Interiores" },
];

export function VehiclePanelDiagram({
  bodyType,
  panels,
  selectedPanelCode,
  onSelectPanel,
}: VehiclePanelDiagramProps) {
  const layout = getPanelLayout(bodyType);
  const panelByCode = new Map(layout.panels.map((p) => [p.code, p]));
  const progressMap = new Map(panels.map((p) => [p.panelCode, p]));
  const generalPanels = layout.panels.filter((p) => p.section === "general");
  const chromeDeletePanels = layout.panels.filter((p) => p.section === "chrome_delete");
  const exteriorDetailPanels = layout.panels.filter((p) => p.section === "exterior_details");
  const interiorPanels = layout.panels.filter((p) => p.section === "interior");
  const bodyPanels = layout.panels.filter((p) => !p.section || p.section === "body");

  const [diagramTab, setDiagramTab] = useState<DiagramTab>(() => {
    const sec = panelByCode.get(selectedPanelCode)?.section;
    if (sec === "chrome_delete" || sec === "exterior_details" || sec === "interior") {
      return sec;
    }
    return "body";
  });

  const handleSelect = (code: string) => {
    const sec = panelByCode.get(code)?.section;
    if (sec === "chrome_delete" || sec === "exterior_details" || sec === "interior") {
      setDiagramTab(sec);
    } else if (sec !== "general") {
      setDiagramTab("body");
    }
    onSelectPanel(code);
  };

  const activeSectionPanels =
    diagramTab === "chrome_delete"
      ? chromeDeletePanels
      : diagramTab === "exterior_details"
        ? exteriorDetailPanels
        : diagramTab === "interior"
          ? interiorPanels
          : bodyPanels;
  const activeDone = activeSectionPanels.filter(
    (panel) => progressMap.get(panel.code)?.status === "completed"
  ).length;
  const activeMinutes = activeSectionPanels.reduce(
    (total, panel) => total + (progressMap.get(panel.code)?.totalMinutes ?? 0),
    0
  );

  const renderPanelChip = (panel: PanelDef) => {
    const p = progressMap.get(panel.code);
    const status = p?.status ?? "pending";
    const isRunning = Boolean(p?.runningEntryId);
    const isSelected = selectedPanelCode === panel.code;
    return (
      <button
        key={panel.code}
        type="button"
        onClick={() => handleSelect(panel.code)}
        aria-pressed={isSelected}
        className={`flex min-h-[40px] items-center justify-between gap-2 rounded-sm border px-2.5 py-1.5 text-left text-xs transition-all cursor-pointer ${
          isSelected
            ? "border-[#f7d46d] bg-[#d3a548]/15 text-[#f1ede5]"
            : status === "completed"
              ? "border-[#68a46b]/35 bg-[#68a46b]/10 text-[#f1ede5] hover:border-[#68a46b]/60"
              : status === "in_progress"
                ? "border-[#d3a548]/35 bg-[#d3a548]/10 text-[#f1ede5] hover:border-[#d3a548]/60"
                : "border-white/[0.06] bg-[#101314] text-[#a9adae] hover:border-white/20 hover:text-[#f1ede5]"
        }`}
      >
        <span className="truncate font-medium">{panel.label}</span>
        <span className="flex shrink-0 items-center gap-1 font-mono text-[11px]">
          {isRunning && <span className="h-2 w-2 rounded-full bg-[#f05a50] animate-pulse" />}
          {status === "completed" && <Check className="h-3.5 w-3.5 text-[#68a46b]" />}
          {p && p.totalMinutes > 0 ? (
            <span className="text-[#f7d46d]">{formatMinutes(p.totalMinutes)}</span>
          ) : !isRunning ? (
            <Clock className="h-3 w-3 text-[#8a9092]/60" />
          ) : null}
        </span>
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#a9adae]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs border border-white/20 bg-[#15191a]" />
            Por fazer
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs border border-[#d3a548] bg-[#d3a548]/25" />
            Em curso
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs border border-[#68a46b] bg-[#68a46b]/25" />
            Concluída
          </span>
        </div>
        <span className="text-[#8a9092]">Clica numa peça para registar tempo</span>
      </div>

      {layout.kind === "car" && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {DIAGRAM_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDiagramTab(tab.id)}
                aria-pressed={diagramTab === tab.id}
                className={`h-8 rounded-sm px-3 text-xs font-semibold transition-colors cursor-pointer ${
                  diagramTab === tab.id
                    ? "bg-[#d3a548] text-[#050606]"
                    : "border border-white/[0.08] bg-[#101314] text-[#a9adae] hover:border-white/20 hover:text-[#f1ede5]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 rounded-sm border border-white/[0.06] bg-[#101314] px-2.5 py-1 text-[11px]">
            <span className="font-mono font-semibold text-[#f1ede5]">
              {activeDone}/{activeSectionPanels.length}
            </span>
            <span className="text-[#8a9092]">peças</span>
            {activeMinutes > 0 && (
              <>
                <span className="text-[#8a9092]/60">·</span>
                <span className="font-mono font-semibold text-[#f7d46d]">
                  {formatMinutes(activeMinutes)}
                </span>
              </>
            )}
          </div>
        </div>
      )}

      <div className="rounded-lg border border-white/[0.06] bg-[#0b0d0e]/80 p-3 sm:p-4">
        {layout.kind === "car" && layout.carShape ? (
          diagramTab === "chrome_delete" ? (
            <ChromeDeleteSvg
              progressMap={progressMap}
              selectedPanelCode={selectedPanelCode}
              onSelectPanel={handleSelect}
              panelByCode={panelByCode}
            />
          ) : diagramTab === "exterior_details" ? (
            <ExteriorDetailsSvg
              progressMap={progressMap}
              selectedPanelCode={selectedPanelCode}
              onSelectPanel={handleSelect}
              panelByCode={panelByCode}
            />
          ) : diagramTab === "interior" ? (
            <InteriorSvg
              progressMap={progressMap}
              selectedPanelCode={selectedPanelCode}
              onSelectPanel={handleSelect}
              panelByCode={panelByCode}
            />
          ) : (
            <CarExplodedSvg
              carShape={layout.carShape}
              progressMap={progressMap}
              selectedPanelCode={selectedPanelCode}
              onSelectPanel={handleSelect}
              panelByCode={panelByCode}
            />
          )
        ) : layout.kind === "motorcycle" ? (
          <MotorcycleSvg
            progressMap={progressMap}
            selectedPanelCode={selectedPanelCode}
            onSelectPanel={onSelectPanel}
            panelByCode={panelByCode}
          />
        ) : (
          <div className="flex justify-center py-8">
            {layout.panels.map((panel) => {
              const p = progressMap.get(panel.code);
              const selected = selectedPanelCode === panel.code;
              return (
                <button
                  key={panel.code}
                  type="button"
                  onClick={() => onSelectPanel(panel.code)}
                  className={`flex items-center gap-2 rounded-md border px-5 py-3 text-sm font-semibold transition-all cursor-pointer ${
                    selected
                      ? "border-[#f7d46d] bg-[#d3a548]/20 text-[#f1ede5]"
                      : "border-white/10 bg-[#15191a] text-[#a9adae] hover:border-white/20"
                  }`}
                >
                  <span>{panel.label}</span>
                  {p && p.totalMinutes > 0 && (
                    <span className="font-mono text-xs text-[#f7d46d]">
                      {formatMinutes(p.totalMinutes)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Serviços gerais da viatura: Lavagem total & Cerâmico final */}
      {generalPanels.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8a9092]">
            Lavagem &amp; acabamento geral
          </span>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {generalPanels.map((panel) => {
              const p = progressMap.get(panel.code);
              const status = p?.status ?? "pending";
              const isRunning = Boolean(p?.runningEntryId);
              const isSelected = selectedPanelCode === panel.code;
              const Icon =
                panel.code === "full_wash"
                  ? Droplets
                  : panel.code === "vinyl_removal"
                    ? Layers
                    : Sparkles;

              return (
                <button
                  key={panel.code}
                  type="button"
                  onClick={() => onSelectPanel(panel.code)}
                  aria-pressed={isSelected}
                  className={`flex min-h-[46px] items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-xs transition-all cursor-pointer ${
                    isSelected
                      ? "border-[#f7d46d] bg-[#d3a548]/15 text-[#f1ede5]"
                      : status === "completed"
                        ? "border-[#68a46b]/40 bg-[#68a46b]/12 text-[#f1ede5] hover:border-[#68a46b]/60"
                        : status === "in_progress"
                          ? "border-[#d3a548]/40 bg-[#d3a548]/10 text-[#f1ede5] hover:border-[#d3a548]/60"
                          : "border-white/[0.08] bg-[#15191a] text-[#f1ede5] hover:border-white/20"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Icon className="h-4 w-4 shrink-0 text-[#d3a548]" />
                    <div className="min-w-0">
                      <span className="block truncate font-semibold">{panel.label}</span>
                      {panel.optional && (
                        <span className="text-[10px] text-[#8a9092]">Opcional (se necessário)</span>
                      )}
                    </div>
                  </div>
                  <span className="flex shrink-0 items-center gap-1 font-mono text-[11px]">
                    {isRunning && <span className="h-2 w-2 rounded-full bg-[#f05a50] animate-pulse" />}
                    {status === "completed" && <Check className="h-3.5 w-3.5 text-[#68a46b]" />}
                    {p && p.totalMinutes > 0 ? (
                      <span className="text-[#f7d46d]">{formatMinutes(p.totalMinutes)}</span>
                    ) : !isRunning ? (
                      <Clock className="h-3.5 w-3.5 text-[#8a9092]/70" />
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Detalhes Exteriores · PPF / Preto */}
      {exteriorDetailPanels.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8a9092]">
            Detalhes Exteriores · PPF / Preto (opcional)
          </span>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {exteriorDetailPanels.map(renderPanelChip)}
          </div>
        </div>
      )}

      {/* Chrome Delete */}
      {chromeDeletePanels.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8a9092]">
            Chrome Delete (opcional)
          </span>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {chromeDeletePanels.map(renderPanelChip)}
          </div>
        </div>
      )}

      {/* Interiores (Detalhes em preto / PPF) */}
      {interiorPanels.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8a9092]">
            Interiores · Detalhes em preto / PPF (opcional)
          </span>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {interiorPanels.map(renderPanelChip)}
          </div>
        </div>
      )}

      {/* Lista rápida acessível (útil em mobile e para peças pequenas como espelhos/pilares) */}
      <div className="flex flex-col gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8a9092]">
          Peças da carroçaria
        </span>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {bodyPanels.map(renderPanelChip)}
        </div>
      </div>
    </div>
  );
}
