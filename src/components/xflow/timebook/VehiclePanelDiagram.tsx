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
            : "rgba(247, 212, 109, 0.16)",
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
    fill: "#15191a",
    stroke: "rgba(255, 255, 255, 0.16)",
    strokeWidth: 1.2,
  };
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
      className="cursor-pointer outline-none focus-visible:brightness-125 group"
    >
      <path
        d={d}
        fill={style.fill}
        stroke={style.stroke}
        strokeWidth={style.strokeWidth}
        strokeLinejoin="round"
        className="transition-all duration-150 group-hover:brightness-125"
      />
      {labelX !== undefined && labelY !== undefined && shortLabel && (
        <text
          x={labelX}
          y={labelY}
          textAnchor="middle"
          dominantBaseline="central"
          className="pointer-events-none select-none fill-[#f1ede5]/80 text-[10px] font-semibold tracking-tight"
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
          className="pointer-events-none select-none fill-[#f7d46d] font-mono text-[9px] font-bold"
        >
          {formatMinutes(minutes)}
        </text>
      )}
      {isRunning && labelX !== undefined && labelY !== undefined && (
        <circle
          cx={labelX + (shortLabel ? 26 : 14)}
          cy={labelY - 8}
          r={4}
          fill="#f05a50"
          className="animate-pulse"
        />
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
        "door_handles_left",
        "M 52,248 L 88,248 L 88,274 L 52,274 Z",
        70,
        261,
        "Pux. E"
      )}
      {renderPart(
        "pillars_left",
        "M 136,190 L 152,190 L 152,394 L 136,394 Z",
        144,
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
        "M 56,286 L 88,286 L 88,394 L 56,394 Z",
        72,
        340,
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
        "door_handles_right",
        "M 332,248 L 368,248 L 368,274 L 332,274 Z",
        350,
        261,
        "Pux. D"
      )}
      {renderPart(
        "pillars_right",
        "M 268,190 L 284,190 L 284,394 L 268,394 Z",
        276,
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
        "M 332,286 L 364,286 L 364,394 L 332,394 Z",
        348,
        340,
        "Emb. D"
      )}

      {/* Etiquetas de orientação */}
      <text x="210" y="16" textAnchor="middle" className="fill-[#8a9092] text-[9px] uppercase tracking-widest">
        Frente
      </text>
      <text x="210" y="548" textAnchor="middle" className="fill-[#8a9092] text-[9px] uppercase tracking-widest">
        Traseira
      </text>
      <text x="32" y="292" textAnchor="middle" className="fill-[#8a9092] text-[9px] uppercase">
        Esq.
      </text>
      <text x="388" y="292" textAnchor="middle" className="fill-[#8a9092] text-[9px] uppercase">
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
      viewBox="0 0 440 360"
      className="mx-auto w-full max-w-[420px] select-none"
      role="img"
      aria-label="Diagrama visual de Chrome Delete"
    >
      {/* Silhueta lateral decorativa do carro */}
      <path
        d="M 48,184 Q 58,144 128,136 L 178,94 Q 245,86 314,98 L 368,142 Q 396,154 396,184 L 392,208 L 52,208 Z"
        fill="#0c0f10"
        stroke="rgba(255,255,255,0.1)"
        strokeWidth="1.2"
      />
      <circle cx="116" cy="208" r="24" fill="#07090a" stroke="rgba(255,255,255,0.12)" strokeWidth="1.5" />
      <circle cx="328" cy="208" r="24" fill="#07090a" stroke="rgba(255,255,255,0.12)" strokeWidth="1.5" />

      {/* Barras / frisos de tejadilho */}
      {renderPart(
        "chrome_roof_rails",
        "M 176,72 L 310,72 L 310,94 L 176,94 Z",
        243,
        83,
        "Barras tejadilho"
      )}

      {/* Frisos das janelas */}
      {renderPart(
        "chrome_window_trim",
        "M 142,102 L 334,102 L 348,142 L 128,142 Z",
        238,
        122,
        "Frisos janelas"
      )}

      {/* Puxadores */}
      {renderPart(
        "chrome_door_handles",
        "M 186,154 L 288,154 L 288,180 L 186,180 Z",
        237,
        167,
        "Puxadores"
      )}

      {/* Embaladeiras */}
      {renderPart(
        "chrome_rockers",
        "M 146,192 L 298,192 L 298,218 L 146,218 Z",
        222,
        205,
        "Embaladeiras"
      )}

      {/* Frente: Grelha + frisos superiores & Frisos para-choques dianteiro */}
      <text x="115" y="254" textAnchor="middle" className="fill-[#8a9092] text-[9px] uppercase tracking-widest">
        Frente
      </text>
      {renderPart(
        "chrome_grille",
        "M 30,264 L 200,264 L 200,298 L 30,298 Z",
        115,
        281,
        "Grelha + frisos sup."
      )}
      {renderPart(
        "chrome_front_bumper",
        "M 30,306 L 200,306 L 200,342 L 30,342 Z",
        115,
        324,
        "Frisos p-choques fr."
      )}

      {/* Traseira: Emblemas/frisos & Frisos para-choques traseiro */}
      <text x="325" y="254" textAnchor="middle" className="fill-[#8a9092] text-[9px] uppercase tracking-widest">
        Traseira
      </text>
      {renderPart(
        "chrome_emblems_trim",
        "M 240,264 L 410,264 L 410,298 L 240,298 Z",
        325,
        281,
        "Emblemas / frisos"
      )}
      {renderPart(
        "chrome_rear_bumper",
        "M 240,306 L 410,306 L 410,342 L 240,342 Z",
        325,
        324,
        "Frisos p-choques tr."
      )}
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
      viewBox="0 0 420 340"
      className="mx-auto w-full max-w-[400px] select-none"
      role="img"
      aria-label="Diagrama visual de Detalhes Exteriores"
    >
      {/* Contorno central do carro (vista de cima) */}
      <path
        d="M 155,34 Q 210,18 265,34 L 272,298 Q 210,316 148,298 Z"
        fill="#0c0f10"
        stroke="rgba(255,255,255,0.1)"
        strokeWidth="1.2"
      />
      <text x="210" y="166" textAnchor="middle" className="fill-[#8a9092]/70 text-[10px] uppercase tracking-widest">
        Detalhes Exteriores
      </text>

      {/* Lado Esquerdo */}
      <text x="74" y="34" textAnchor="middle" className="fill-[#8a9092] text-[9px] uppercase">
        Esquerda
      </text>
      {renderPart(
        "door_handles_left",
        "M 24,52 L 136,52 L 136,112 L 24,112 Z",
        80,
        82,
        "Puxadores + cav. E"
      )}
      {renderPart(
        "pillars_left",
        "M 24,126 L 136,126 L 136,198 L 24,198 Z",
        80,
        162,
        "Pilares / frisos E"
      )}
      {renderPart(
        "door_sills_left",
        "M 24,212 L 136,212 L 136,282 L 24,282 Z",
        80,
        247,
        "Soleiras E"
      )}

      {/* Lado Direito */}
      <text x="346" y="34" textAnchor="middle" className="fill-[#8a9092] text-[9px] uppercase">
        Direita
      </text>
      {renderPart(
        "door_handles_right",
        "M 284,52 L 396,52 L 396,112 L 284,112 Z",
        340,
        82,
        "Puxadores + cav. D"
      )}
      {renderPart(
        "pillars_right",
        "M 284,126 L 396,126 L 396,198 L 284,198 Z",
        340,
        162,
        "Pilares / frisos D"
      )}
      {renderPart(
        "door_sills_right",
        "M 284,212 L 396,212 L 396,282 L 284,282 Z",
        340,
        247,
        "Soleiras D"
      )}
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
      viewBox="0 0 440 340"
      className="mx-auto w-full max-w-[420px] select-none"
      role="img"
      aria-label="Diagrama visual do Interior (PPF / Black Piano)"
    >
      {/* Contorno do tablier */}
      <path
        d="M 42,64 Q 220,26 398,64 L 406,184 Q 220,172 34,184 Z"
        fill="#0c0f10"
        stroke="rgba(255,255,255,0.1)"
        strokeWidth="1.2"
      />

      {/* Volante decorativo */}
      <circle cx="116" cy="128" r="34" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="4" />
      <circle cx="116" cy="128" r="10" fill="#15191a" stroke="rgba(255,255,255,0.12)" strokeWidth="1.2" />

      {/* Ecrãs / display (PPF) */}
      {renderPart(
        "interior_screen_ppf",
        "M 164,54 L 334,54 L 334,104 L 164,104 Z",
        249,
        79,
        "Ecrã / Display (PPF)"
      )}

      {/* Frisos do tablier */}
      {renderPart(
        "interior_dashboard_trim",
        "M 164,114 L 378,114 L 378,154 L 164,154 Z",
        271,
        134,
        "Frisos tablier"
      )}

      {/* Consola central */}
      {renderPart(
        "interior_console",
        "M 164,174 L 276,174 L 276,246 L 164,246 Z",
        220,
        210,
        "Consola central"
      )}

      {/* Detalhes preto / Black Piano */}
      {renderPart(
        "interior_piano_black",
        "M 164,256 L 276,256 L 276,316 L 164,316 Z",
        220,
        286,
        "Black Piano (PPF)"
      )}

      {/* Frisos das portas interiores */}
      {renderPart(
        "interior_door_trims",
        "M 24,186 L 136,186 L 136,304 L 24,304 Z",
        80,
        245,
        "Frisos portas int."
      )}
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
