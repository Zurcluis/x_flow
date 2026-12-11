"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useUrlState } from "@/lib/url-state";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Vehicle } from "@/domains/vehicles/types";
import type { FilmInput } from "@/server/films";
import {
  createFilmAction,
  deleteFilmAction,
  setFilmActiveAction,
  updateFilmAction,
} from "@/app/actions/films";
import Link from "next/link";
import {
  Sparkles,
  ArrowRight,
  Car,
  Sliders,
  Info,
  Box,
  Image as ImageIcon,
  Layers,
  Settings2,
  Pencil,
  Power,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import {
  calculateColorContrast,
  recommendCoverageLevel,
  formatCoverageLabel,
} from "@/domains/intelligence/vision-analyzer";
import { FinishPreset } from "@/domains/intelligence/types";
import {
  CarFinishOption,
  CAR_FINISH_OPTIONS,
} from "@/lib/car-finish";

// Canvas WebGL só no cliente (WebGL não existe em SSR)
const CarStudio3D = dynamic(
  () => import("@/components/xflow/simulator/CarStudio3D").then((m) => m.CarStudio3D),
  { ssr: false, loading: () => null }
);

// Parâmetros de negócio — configuráveis, alinhados com o blueprint (33 €/h)
const HOURLY_RATE_EUR = 33;
const PRICE_MULTIPLIER = 2.5;
const MATERIAL_METERS: Record<"exterior" | "extended" | "integral", number> = {
  exterior: 14,
  extended: 17,
  integral: 21,
};
const LABOR_HOURS: Record<"exterior" | "extended" | "integral", number> = {
  exterior: 24,
  extended: 30,
  integral: 36,
};
const HIGH_CONTRAST_EXTRA_HOURS = 4;
const SUV_EXTRA_HOURS = 4;
const HIGH_CONTRAST_ZONES = [
  "Puxadores",
  "Retrovisores",
  "Emblemas",
  "Óticas",
  "Frisos",
  "Borrachas",
  "Arestas de capô e mala",
  "Uniões de para-choques",
  "Entradas de cavas",
];

const FILM_TYPE_OPTIONS: ReadonlyArray<[FilmInput["type"], string]> = [
  ["clear_ppf_gloss", "PPF brilho"],
  ["clear_ppf_matte", "PPF mate"],
  ["color_ppf", "Color PPF"],
  ["vinyl_wrap", "Vinil"],
  ["chrome_delete", "Chrome delete"],
];

const FILM_FINISH_OPTIONS: ReadonlyArray<[FilmInput["textureEffect"], string]> = [
  ["gloss", "Brilho"],
  ["satin", "Satinado"],
  ["matte", "Mate"],
  ["carbon", "Carbono"],
];

type FilmFormState = {
  name: string;
  brand: string;
  sku: string;
  type: FilmInput["type"];
  textureEffect: FilmInput["textureEffect"];
  colorHex: string;
  glossGu: string;
  metallic: string;
  flakeScale: string;
  costPerMeter: string;
  warrantyYears: string;
  active: boolean;
};

const EMPTY_FILM_FORM: FilmFormState = {
  name: "",
  brand: "",
  sku: "",
  type: "color_ppf",
  textureEffect: "gloss",
  colorHex: "#101314",
  glossGu: "80",
  metallic: "0",
  flakeScale: "0",
  costPerMeter: "0",
  warrantyYears: "5",
  active: true,
};

function presetTargetFamily(preset: FinishPreset): string {
  if (preset.type.startsWith("clear_ppf")) return "clear";
  const n = preset.name.toLowerCase();
  if (n.includes("black")) return "black";
  if (n.includes("grey") || n.includes("gray")) return "dark_grey";
  if (n.includes("white")) return "white";
  if (n.includes("silver")) return "silver";
  if (n.includes("blue")) return "dark_blue";
  if (n.includes("green")) return "green";
  if (n.includes("red")) return "red";
  return "custom";
}

function shortBrand(brand: string): string {
  if (/3m/i.test(brand)) return "3M";
  if (/avery/i.test(brand)) return "Avery";
  if (/carlike/i.test(brand)) return "Carlike";
  if (/xpel/i.test(brand)) return "XPEL";
  if (/stek/i.test(brand)) return "Stek";
  if (/inozetek/i.test(brand)) return "Inozetek";
  if (/kpmf/i.test(brand)) return "KPMF";
  return brand;
}

function SimulatorEmpty({
  hasVehicles,
  hasFilms,
}: {
  hasVehicles: boolean;
  hasFilms: boolean;
}) {
  return (
    <div className="flex flex-col gap-6 pb-12">
      <div className="flex flex-col pb-4 border-b border-white/[0.04]">
        <div className="flex items-center gap-2 mb-1">
          <Badge variant="gold" className="text-[11px] uppercase font-mono tracking-wider">
            Pré-visualização indisponível
          </Badge>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-[#f1ede5]">
          Simulador de Acabamentos e Cores
        </h1>
        <p className="text-sm text-[#a9adae]">
          O simulador só mostra dados reais da organização atual.
        </p>
      </div>

      <Card className="p-6 bg-[#101314] border-white/[0.06] flex flex-col gap-4">
        {!hasVehicles && (
          <div className="flex items-start gap-3">
            <Car className="h-5 w-5 text-[#d3a548] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#f1ede5]">
                Sem viaturas registadas nesta organização.
              </p>
              <p className="text-xs text-[#a9adae] mt-1">
                Regista uma viatura para usar o simulador com fotografias e dados reais.
              </p>
            </div>
          </div>
        )}
        {!hasFilms && (
          <div className="flex items-start gap-3">
            <Layers className="h-5 w-5 text-[#d3a548] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#f1ede5]">
                Sem películas no catálogo desta organização.
              </p>
              <p className="text-xs text-[#a9adae] mt-1">
                O simulador não carrega catálogos globais nem de outras organizações.
              </p>
            </div>
          </div>
        )}
        {hasVehicles && (
          <div>
            <Link
              href="/vehicles"
              className={buttonStyles({ variant: "outline", size: "sm" })}
            >
              Ver viaturas
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}
      </Card>
    </div>
  );
}

export function SimulatorView({
  vehicles,
  coverPhotos,
  films,
  canManageFilms,
}: {
  vehicles: Vehicle[];
  coverPhotos: Record<string, string>;
  films: FinishPreset[];
  canManageFilms: boolean;
}) {
  const hasVehicles = vehicles.length > 0;
  const hasFilms = films.some((f) => f.active !== false);

  if (!hasVehicles || !hasFilms) {
    return <SimulatorEmpty hasVehicles={hasVehicles} hasFilms={hasFilms} />;
  }

  return (
    <SimulatorStudio
      vehicles={vehicles}
      coverPhotos={coverPhotos}
      films={films}
      canManageFilms={canManageFilms}
    />
  );
}

function SimulatorStudio({
  vehicles: vehiclesProp,
  coverPhotos,
  films,
  canManageFilms,
}: {
  vehicles: Vehicle[];
  coverPhotos: Record<string, string>;
  films: FinishPreset[];
  canManageFilms: boolean;
}) {
  const router = useRouter();
  const [vehicles] = useState(vehiclesProp);
  const [selectedVehicleId, setSelectedVehicleId] = useUrlState<string>(
    "vehicle",
    vehicles[0].id
  );
  const presets = films;
  const activePresets = useMemo(
    () => presets.filter((p) => p.active !== false),
    [presets]
  );
  const [selectedPresetId, setSelectedPresetId] = useState<string>(() => {
    const first = films.find((f) => f.active !== false) ?? films[0];
    return first.id;
  });
  const selectedPreset =
    activePresets.find((p) => p.id === selectedPresetId) ?? activePresets[0];
  const [selectedCoverage, setSelectedCoverage] = useUrlState<
    "exterior" | "extended" | "integral"
  >("coverage", "extended", ["exterior", "extended", "integral"]);
  const [sliderPos, setSliderPos] = useState(50);
  const [applyMode, setApplyMode] = useUrlState<"panels" | "car">(
    "mode",
    "panels",
    ["panels", "car"]
  );
  const [view, setView] = useUrlState<"3d" | "photo">("view", "3d", ["3d", "photo"]);
  const [brandKey, setBrandKey] = useState<string | null>(null);
  const [finishOverride, setFinishOverride] = useState<CarFinishOption>("film");

  const [filmsOpen, setFilmsOpen] = useState(false);
  const [editingFilmId, setEditingFilmId] = useState<string | null>(null);
  const [filmForm, setFilmForm] = useState<FilmFormState>(EMPTY_FILM_FORM);
  const [filmError, setFilmError] = useState<string | null>(null);
  const [savingFilm, setSavingFilm] = useState(false);
  const [confirmDeleteFilmId, setConfirmDeleteFilmId] = useState<string | null>(null);
  const [filmFeedback, setFilmFeedback] = useState<
    { tone: "success" | "error"; text: string } | null
  >(null);

  const brandGroups = useMemo(() => {
    const map = new Map<string, { key: string; short: string; films: FinishPreset[] }>();
    for (const f of activePresets) {
      if (!map.has(f.brand)) {
        map.set(f.brand, { key: f.brand, short: shortBrand(f.brand), films: [] });
      }
      map.get(f.brand)!.films.push(f);
    }
    return [...map.values()];
  }, [activePresets]);
  const activeBrand = brandGroups.some((g) => g.key === brandKey)
    ? brandKey
    : brandGroups[0]?.key ?? null;
  const visibleFilms = brandGroups.find((g) => g.key === activeBrand)?.films ?? [];

  const selectedVehicle =
    vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0];
  const coverPhoto = coverPhotos[selectedVehicle.id];

  const originalColorFamily = selectedVehicle.originalColorFamily || "green";
  const targetColorFamily = presetTargetFamily(selectedPreset);
  const isClearFilm = selectedPreset.type.startsWith("clear_ppf");
  const serviceType = isClearFilm ? "PPF" : "Wrap";
  const effectiveGlossGu =
    finishOverride === "film"
      ? selectedPreset.glossGu
      : finishOverride === "gloss"
        ? 95
        : finishOverride === "satin"
          ? 55
          : 15;
  const finishLabel =
    CAR_FINISH_OPTIONS.find((option) => option.id === finishOverride)?.label ??
    "Película";
  const previewEffect =
    finishOverride === "film" ? selectedPreset.textureEffect : finishOverride;

  // Simulação física (canvas, preservação de luminância) — fallback CSS enquanto processa
  const [simResult, setSimResult] = useState<{ key: string; url: string | null }>({
    key: "",
    url: null,
  });
  const canSimulate =
    selectedPreset.textureEffect !== "carbon" && effectiveGlossGu !== undefined;
  const simKey = `${selectedVehicle.id}|${selectedPreset.id}|${finishOverride}|${coverPhoto ? "foto" : "sem"}|${applyMode}`;

  useEffect(() => {
    if (!coverPhoto || !canSimulate || effectiveGlossGu === undefined) return;
    let cancelled = false;
    import("@/lib/film-simulation")
      .then(({ simulateFilmOnPhoto }) =>
        simulateFilmOnPhoto(coverPhoto, {
          colorHex: selectedPreset.colorHex,
          glossGu: effectiveGlossGu,
          metallic: selectedPreset.metallic ?? 0,
          flakeScale: selectedPreset.flakeScale ?? 0,
          transparent: isClearFilm,
          applyMode,
        })
      )
      .then((url) => {
        if (!cancelled) setSimResult({ key: simKey, url });
      })
      .catch(() => {
        if (!cancelled) setSimResult({ key: simKey, url: null });
      });
    return () => {
      cancelled = true;
    };
  }, [coverPhoto, simKey, canSimulate, isClearFilm, effectiveGlossGu, selectedPreset.colorHex, selectedPreset.metallic, selectedPreset.flakeScale, applyMode]);

  const simUrl = simResult.key === simKey ? simResult.url : null;
  const simPending = Boolean(coverPhoto) && canSimulate && simUrl === null;

  const contrastLevel = calculateColorContrast(
    originalColorFamily,
    targetColorFamily
  );

  const recommendedCoverage = useMemo(
    () => recommendCoverageLevel(contrastLevel, serviceType) as "exterior" | "extended" | "integral",
    [contrastLevel, serviceType]
  );

  // Sincroniza a cobertura com a recomendação (padrão "adjust state on prop change")
  const [prevRecommended, setPrevRecommended] = useState<string | null>(null);
  if (prevRecommended !== recommendedCoverage) {
    setPrevRecommended(recommendedCoverage);
    setSelectedCoverage(recommendedCoverage);
  }

  // Estimativa determinística (blueprint secção 11: custo direto + margem)
  const meters = MATERIAL_METERS[selectedCoverage] + (contrastLevel === "high" ? 2 : 0);
  const materialCost = (meters * selectedPreset.costPerMeterCents) / 100;

  const isLargeBody = ["suv", "van", "pickup"].includes(selectedVehicle.bodyType);
  const laborHours =
    LABOR_HOURS[selectedCoverage] +
    (contrastLevel === "high" ? HIGH_CONTRAST_EXTRA_HOURS : 0) +
    (isLargeBody ? SUV_EXTRA_HOURS : 0);
  const laborCost = laborHours * HOURLY_RATE_EUR;

  const directCost = materialCost + laborCost;
  const sellingPrice = Math.round(directCost * PRICE_MULTIPLIER);
  const marginPct = Math.round(((sellingPrice - directCost) / sellingPrice) * 100);

  const eur = (v: number) =>
    v.toLocaleString("pt-PT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

  const quoteHref = `/quotes/new?vehicle=${selectedVehicle.id}&finish=${encodeURIComponent(selectedPreset.name)}&coverage=${selectedCoverage}`;

  function patchFilmForm(patch: Partial<FilmFormState>) {
    setFilmForm((prev) => ({ ...prev, ...patch }));
  }

  function openFilmsModal() {
    setFilmsOpen(true);
    setEditingFilmId(null);
    setFilmForm(EMPTY_FILM_FORM);
    setFilmError(null);
    setConfirmDeleteFilmId(null);
    setFilmFeedback(null);
  }

  function openEditFilm(film: FinishPreset) {
    setFilmsOpen(true);
    setEditingFilmId(film.id);
    setFilmForm({
      name: film.name,
      brand: film.brand,
      sku: film.sku ?? "",
      type: film.type,
      textureEffect: film.textureEffect,
      colorHex: film.colorHex,
      glossGu: String(film.glossGu ?? 80),
      metallic: String(film.metallic ?? 0),
      flakeScale: String(film.flakeScale ?? 0),
      costPerMeter: (film.costPerMeterCents / 100).toFixed(2),
      warrantyYears: String(film.warrantyYears),
      active: film.active !== false,
    });
    setFilmError(null);
    setConfirmDeleteFilmId(null);
    setFilmFeedback(null);
  }

  async function submitFilm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingFilm) return;
    const filmId = editingFilmId;
    setSavingFilm(true);
    setFilmError(null);
    const input: FilmInput = {
      name: filmForm.name,
      brand: filmForm.brand,
      sku: filmForm.sku.trim() ? filmForm.sku.trim() : undefined,
      type: filmForm.type,
      textureEffect: filmForm.textureEffect,
      colorHex: filmForm.colorHex,
      glossGu: Number(filmForm.glossGu),
      metallic: Number(filmForm.metallic),
      flakeScale: Number(filmForm.flakeScale),
      costPerMeterCents: Math.round(Number(filmForm.costPerMeter) * 100),
      warrantyYears: Number(filmForm.warrantyYears),
      active: filmForm.active,
    };
    const result = filmId
      ? await updateFilmAction(filmId, input)
      : await createFilmAction(input);
    setSavingFilm(false);
    if (!result.ok) {
      setFilmError(result.error);
      return;
    }
    setEditingFilmId(null);
    setFilmForm(EMPTY_FILM_FORM);
    setFilmFeedback({
      tone: "success",
      text: filmId ? "Película atualizada." : "Película criada.",
    });
    router.refresh();
  }

  async function toggleFilmActive(film: FinishPreset) {
    if (savingFilm) return;
    const nextActive = film.active === false;
    setSavingFilm(true);
    setFilmError(null);
    const result = await setFilmActiveAction(film.id, nextActive);
    setSavingFilm(false);
    if (!result.ok) {
      setFilmError(result.error);
      return;
    }
    setFilmFeedback({
      tone: "success",
      text: nextActive ? "Película reativada." : "Película desativada.",
    });
    router.refresh();
  }

  async function confirmDeleteFilm() {
    const filmId = confirmDeleteFilmId;
    if (!filmId || savingFilm) return;
    setSavingFilm(true);
    setFilmError(null);
    const result = await deleteFilmAction(filmId);
    setSavingFilm(false);
    if (!result.ok) {
      setFilmError(result.error);
      return;
    }
    if (editingFilmId === filmId) {
      setEditingFilmId(null);
      setFilmForm(EMPTY_FILM_FORM);
    }
    setConfirmDeleteFilmId(null);
    setFilmFeedback({ tone: "success", text: "Película eliminada." });
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.04]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Badge
              variant="gold"
              className="text-[11px] uppercase font-mono tracking-wider flex items-center gap-1"
            >
              <Sparkles className="h-3 w-3" />
              Estúdio de Acabamentos 3D & Simulação
            </Badge>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#f1ede5]">
            Simulador de Acabamentos e Cores
          </h1>
          <p className="text-sm text-[#a9adae]">
            Simulação fidedigna de película PPF, vinil e Chrome Delete com análise em direto de contraste e cobertura.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canManageFilms && (
            <button
              type="button"
              onClick={openFilmsModal}
              className={buttonStyles({ variant: "outline", size: "md" })}
            >
              <Settings2 className="h-4 w-4" />
              <span>Gerir películas</span>
            </button>
          )}
          <Link
            href={quoteHref}
            className={buttonStyles({
              variant: "primary",
              size: "md",
              className: "font-bold",
            })}
          >
            <span>Criar Orçamento com este Acabamento</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* Vehicle Selection Chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2">
        <span className="text-xs font-semibold text-[#a9adae] shrink-0 mr-1">
          Viatura de Teste:
        </span>
        {vehicles.map((v) => {
          const isSelected = v.id === selectedVehicleId;
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => setSelectedVehicleId(v.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer shrink-0 flex items-center gap-2 border ${
                isSelected
                  ? "bg-[#d3a548] text-[#050606] border-[#d3a548]"
                  : "bg-[#101314] text-[#a9adae] border-white/[0.08] hover:border-white/20"
              }`}
            >
              <Car className="h-3.5 w-3.5" />
              <span>
                {v.make} {v.model} ({v.plateDisplay})
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
      {/* Coluna esquerda: palco + análise */}
      <div className="flex flex-col gap-4 min-w-0">
      {/* Modo de visualização + área de aplicação (modo foto) */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setView("3d")}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wide transition-all cursor-pointer border ${
              view === "3d"
                ? "bg-[#d3a548] text-[#050606] border-[#d3a548]"
                : "bg-[#101314] text-[#a9adae] border-white/[0.08] hover:border-white/25"
            }`}
          >
            <Box className="h-3.5 w-3.5" />
            Estúdio 3D
          </button>
          <button
            type="button"
            onClick={() => setView("photo")}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wide transition-all cursor-pointer border ${
              view === "photo"
                ? "bg-[#d3a548] text-[#050606] border-[#d3a548]"
                : "bg-[#101314] text-[#a9adae] border-white/[0.08] hover:border-white/25"
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" />
            Foto real
          </button>

          <div className="flex flex-wrap items-center gap-1.5 sm:ml-1 sm:pl-2 sm:border-l sm:border-white/[0.08]" role="group" aria-label="Acabamento">
            <span className="hidden sm:inline text-[10px] uppercase tracking-wider font-mono text-[#8a9092]">
              Acabamento
            </span>
            {CAR_FINISH_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setFinishOverride(option.id)}
                aria-pressed={finishOverride === option.id}
                title={
                  option.id === "film"
                    ? "Acabamento definido pela película (GU do catálogo)"
                    : `Pré-visualizar em ${option.label.toLowerCase()}`
                }
                className={`px-2.5 py-1.5 rounded-full text-[11px] font-bold transition-all cursor-pointer border ${
                  finishOverride === option.id
                    ? "bg-[#d3a548] text-[#050606] border-[#d3a548]"
                    : "bg-[#101314] text-[#a9adae] border-white/[0.08] hover:border-white/25"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {view === "photo" && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[#a9adae] shrink-0 mr-1">
              Aplicar película a:
            </span>
            {(
              [
                ["panels", "Só chapa metálica"],
                ["car", "Viatura toda"],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setApplyMode(mode)}
                className={`px-2 py-1 rounded text-[11px] font-bold uppercase transition-all cursor-pointer ${
                  applyMode === mode
                    ? "bg-[#d3a548] text-[#050606]"
                    : "bg-white/[0.04] text-[#a9adae] hover:bg-white/[0.08]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Visual Simulation Stage */}
      <div className="relative w-full h-80 sm:h-[26rem] rounded-[20px] overflow-hidden bg-gradient-to-b from-[#0e1214] to-[#060809] border border-white/[0.08] flex items-center justify-center p-6 shadow-2xl">
        {/* Background Ambient Studio Light */}
        <div
          style={{
            backgroundColor: isClearFilm ? "#0e1214" : selectedPreset.colorHex,
            opacity: 0.15,
          }}
          className="absolute inset-0 blur-3xl transition-all duration-700 pointer-events-none"
        />

        {/* Vehicle Render */}
        {view === "3d" ? (
          <div className="absolute inset-0 z-10">
            <CarStudio3D
              film={{
                name: selectedPreset.name,
                colorHex: selectedPreset.colorHex,
                textureEffect: selectedPreset.textureEffect,
                glossGu: selectedPreset.glossGu,
                metallic: selectedPreset.metallic,
                flakeScale: selectedPreset.flakeScale,
                transparent: isClearFilm,
                finishOverride:
                  finishOverride === "film" ? undefined : finishOverride,
              }}
            />
          </div>
        ) : (
        <div className="relative z-10 w-full max-w-2xl h-full flex flex-col items-center justify-center select-none">
          {coverPhoto ? (
            <div className="relative w-full h-full flex items-center justify-center">
              {/* Original (base) */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={coverPhoto}
                alt={`${selectedVehicle.make} ${selectedVehicle.model} original`}
                className="max-h-64 sm:max-h-72 w-auto object-contain drop-shadow-[0_20px_30px_rgba(0,0,0,0.8)] pointer-events-none"
              />

              {/* Simulated (tinted, clipped from the left by the slider) */}
              <div
                className="absolute inset-0 flex items-center justify-center pointer-events-none"
                style={{ clipPath: `inset(0 0 0 ${sliderPos}%)` }}
              >
                {simUrl ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={simUrl}
                      alt={`${selectedVehicle.make} ${selectedVehicle.model} simulado`}
                      className="max-h-64 sm:max-h-72 w-auto object-contain drop-shadow-[0_20px_30px_rgba(0,0,0,0.8)]"
                    />
                    {selectedPreset.textureEffect === "carbon" && (
                      <div
                        className="absolute inset-0 opacity-20"
                        style={{
                          backgroundImage:
                            "repeating-linear-gradient(45deg, rgba(255,255,255,0.25) 0 2px, transparent 2px 4px)",
                        }}
                      />
                    )}
                  </>
                ) : (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={coverPhoto}
                      alt={`${selectedVehicle.make} ${selectedVehicle.model} simulado`}
                      className="max-h-64 sm:max-h-72 w-auto object-contain drop-shadow-[0_20px_30px_rgba(0,0,0,0.8)]"
                    />
                    {!isClearFilm && (
                      <>
                        <div
                          style={{ backgroundColor: selectedPreset.colorHex, mixBlendMode: "color" }}
                          className="absolute inset-0"
                        />
                        <div
                          style={{ backgroundColor: selectedPreset.colorHex, mixBlendMode: "multiply", opacity: 0.3 }}
                          className="absolute inset-0"
                        />
                      </>
                    )}
                    {previewEffect === "gloss" && (
                      <div className="absolute inset-0 bg-gradient-to-b from-white/20 via-transparent to-black/25" />
                    )}
                    {previewEffect === "satin" && (
                      <div className="absolute inset-0 bg-gradient-to-b from-white/10 via-transparent to-black/15" />
                    )}
                    {previewEffect === "matte" && (
                      <div
                        className="absolute inset-0"
                        style={{ backdropFilter: "saturate(0.65) contrast(0.95)" }}
                      />
                    )}
                    {selectedPreset.textureEffect === "carbon" && (
                      <div
                        className="absolute inset-0 opacity-20"
                        style={{
                          backgroundImage:
                            "repeating-linear-gradient(45deg, rgba(255,255,255,0.25) 0 2px, transparent 2px 4px)",
                        }}
                      />
                    )}
                    {simPending && (
                      <div className="absolute bottom-12 left-1/2 -translate-x-1/2 px-2 py-1 rounded-full bg-[#050606]/85 border border-white/[0.1] text-[10px] text-[#a9adae]">
                        a processar simulação física…
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Divider handle */}
              <div
                className="absolute top-0 bottom-0 w-px bg-[#d3a548] pointer-events-none"
                style={{ left: `${sliderPos}%` }}
              >
                <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-8 w-8 rounded-full bg-[#050606]/90 border border-[#d3a548] flex items-center justify-center text-[10px] font-bold text-[#f7d46d]">
                  ↔
                </div>
              </div>

              {/*
                Slider control — cobre toda a área da fotografia para arrastar em
                qualquer sítio (incluindo a pega central). Invisível (opacity-0).
              */}
              <input
                type="range"
                min={2}
                max={98}
                value={sliderPos}
                onChange={(e) => setSliderPos(Number(e.target.value))}
                aria-label="Comparar original e simulado"
                className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-20 appearance-none bg-transparent m-0"
              />

              {/* Labels */}
              <span className="absolute bottom-2 left-3 text-[10px] font-bold uppercase tracking-wider text-[#8a9092] pointer-events-none z-10">
                Original
              </span>
              <span className="absolute bottom-2 right-3 text-[10px] font-bold uppercase tracking-wider text-[#f7d46d] pointer-events-none z-10">
                Simulado · {selectedPreset.name}
              </span>
            </div>
          ) : (
            /* Silhueta vetorial quando não existem fotografias de check-in */
            <svg viewBox="0 0 400 170" className="w-full max-w-xl">
              <path
                d="M30 115 Q28 85 62 78 L108 48 Q120 42 142 42 L258 42 Q288 42 308 62 L340 78 Q372 83 372 108 Q372 120 355 120 L45 120 Q30 120 30 115 Z"
                fill={isClearFilm ? "#3a4043" : selectedPreset.colorHex}
                stroke="rgba(255,255,255,0.25)"
                strokeWidth="2"
              />
              <path
                d="M118 52 L150 50 L150 76 L102 76 Z M160 50 L250 50 L288 76 L160 76 Z"
                fill="#0a0d0e"
                opacity="0.85"
              />
              <circle cx="112" cy="120" r="20" fill="#0a0d0e" stroke="#2a2f31" strokeWidth="4" />
              <circle cx="298" cy="120" r="20" fill="#0a0d0e" stroke="#2a2f31" strokeWidth="4" />
            </svg>
          )}
        </div>
        )}

        {/* Floating Finish Badge on Stage */}
        <div className="hidden sm:flex absolute z-20 top-10 sm:top-[5.25rem] left-2 sm:left-4 p-2 sm:p-3 rounded-md bg-[#050606]/85 backdrop-blur-md border border-white/[0.1] items-center gap-2 sm:gap-3">
          <div
            style={{ backgroundColor: selectedPreset.colorHex }}
            className="h-5 w-5 sm:h-6 sm:w-6 rounded-full border border-white/30"
          />
          <div className="flex flex-col">
            <span className="text-[11px] sm:text-xs font-bold text-[#f1ede5]">
              {selectedPreset.name}
            </span>
            <span className="text-[10px] sm:text-[11px] text-[#d3a548] uppercase tracking-wider font-mono">
              {finishOverride === "film"
                ? `Efeito ${selectedPreset.textureEffect}`
                : `Acabamento ${finishLabel}`}
              {effectiveGlossGu !== undefined && ` · ${Math.round(effectiveGlossGu)} GU`}
            </span>
          </div>
        </div>

      </div>

      {/* Aviso legal do simulador */}
      <div className="flex items-start gap-1.5 -mt-2 px-1 text-[10px] text-[#a9adae]">
        <Info className="h-3.5 w-3.5 text-[#d3a548] shrink-0 mt-0.5" />
        <span>Simulação meramente representativa. A cor final pode variar face ao material real.</span>
      </div>

      {/* Contrast & Coverage Analysis Widget */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-4 bg-[#101314] border-white/[0.06] flex flex-col justify-between gap-2">
          <span className="text-xs text-[#a9adae]">Contraste com a Cor de Origem</span>
          <div className="flex items-center justify-between">
            <span className="font-bold text-sm text-[#f1ede5]">
              {selectedVehicle.originalColorName} → {selectedPreset.name}
            </span>
            <Badge
              variant={contrastLevel === "high" ? "danger" : "gold"}
              className="text-[11px] uppercase font-mono"
            >
              Contraste {contrastLevel === "high" ? "Alto" : "Baixo / Médio"}
            </Badge>
          </div>
          <span className="text-[12px] text-[#a9adae]">
            {contrastLevel === "high"
              ? "Requer acabamentos profundos nas cavas para disfarçar cor de fábrica."
              : "Transição cromática suave sem risco de vincos visíveis."}
          </span>
          {contrastLevel === "high" && !isClearFilm && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {HIGH_CONTRAST_ZONES.map((zone) => (
                <span
                  key={zone}
                  className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#f05a50]/10 text-[#f78e85] border border-[#f05a50]/25"
                >
                  {zone}
                </span>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4 bg-[#101314] border-white/[0.06] flex flex-col justify-between gap-2">
          <span className="text-xs text-[#a9adae]">Nível de Cobertura Recomendado</span>
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm text-[#d3a548]">
              {formatCoverageLabel(recommendedCoverage)}
            </span>
          </div>
          <div className="flex gap-1.5 mt-1">
            {(["exterior", "extended", "integral"] as const).map((cov) => (
              <button
                key={cov}
                type="button"
                onClick={() => setSelectedCoverage(cov)}
                className={`px-2 py-1 rounded text-[11px] font-bold uppercase transition-all cursor-pointer ${
                  selectedCoverage === cov
                    ? "bg-[#d3a548] text-[#050606]"
                    : "bg-white/[0.04] text-[#a9adae] hover:bg-white/[0.08]"
                }`}
              >
                {cov === "exterior" ? "Exterior" : cov === "extended" ? "Estendida" : "Integral"}
              </button>
            ))}
          </div>
        </Card>

        {/* Estimativa determinística */}
        <Card className="p-4 bg-[#101314] border-white/[0.06] flex flex-col gap-2">
          <span className="text-xs text-[#a9adae]">Estimativa de Valor & Material</span>
          <div className="flex items-baseline justify-between">
            <span className="text-xl font-bold text-[#f1ede5] font-mono">
              {eur(sellingPrice)}
            </span>
            <span className="text-xs text-[#68a46b] font-semibold">
              ~{meters}m · ~{laborHours}h
            </span>
          </div>
          <div className="text-[12px] text-[#a9adae] flex flex-col gap-0.5">
            <span className="flex justify-between">
              <span>Material ({meters}m)</span>
              <span className="font-mono">{eur(materialCost)}</span>
            </span>
            <span className="flex justify-between">
              <span>Mão de obra ({laborHours}h × {HOURLY_RATE_EUR}€)</span>
              <span className="font-mono">{eur(laborCost)}</span>
            </span>
            <span className="flex justify-between">
              <span>Custo direto</span>
              <span className="font-mono">{eur(directCost)}</span>
            </span>
            <span className="flex justify-between text-[#f1ede5]">
              <span>Margem estimada</span>
              <span className="font-mono">~{marginPct}%</span>
            </span>
          </div>
          <span className="text-[10px] text-[#747a7c] pt-1">
            Estimativa automática — sujeita a confirmação no orçamento.
          </span>
        </Card>
      </div>
      </div>

      {/* Painel de películas por marca — sempre visível, aplicação instantânea */}
      <aside className="lg:sticky lg:top-4 rounded-[20px] border border-white/[0.08] bg-[#101314] flex flex-col max-h-[calc(100vh-2rem)] overflow-hidden">
        <div className="p-4 pb-2 shrink-0">
          <h3 className="text-sm font-bold text-[#f1ede5] flex items-center gap-2">
            <Sliders className="h-4 w-4 text-[#d3a548]" />
            <span>Catálogo de Películas</span>
            <span className="text-[10px] text-[#747a7c] font-mono ml-auto">{activePresets.length}</span>
          </h3>
          <div className="flex flex-wrap gap-1.5 mt-3">
            {brandGroups.map((g) => (
              <button
                key={g.key}
                type="button"
                onClick={() => setBrandKey(g.key)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer border ${
                  activeBrand === g.key
                    ? "bg-[#d3a548] text-[#050606] border-[#d3a548]"
                    : "bg-white/[0.04] text-[#a9adae] border-transparent hover:bg-white/[0.08]"
                }`}
              >
                {g.short}
                <span className="ml-1 opacity-60 font-mono text-[10px]">{g.films.length}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-y-auto px-4 pb-3 grid grid-cols-2 gap-1.5 min-h-0 content-start">
          {visibleFilms.map((f) => {
            const selected = f.id === selectedPreset.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setSelectedPresetId(f.id)}
                title={`${f.name} · ${f.textureEffect} · ${f.glossGu ?? "?"} GU · ${(f.costPerMeterCents / 100).toFixed(2)} €/m`}
                className={`flex items-center gap-2 px-2 py-1.5 rounded-md border text-left transition-all cursor-pointer ${
                  selected
                    ? "bg-[#d3a548]/15 border-[#d3a548]"
                    : "bg-white/[0.02] border-white/[0.05] hover:border-white/25"
                }`}
              >
                <span
                  className="h-5 w-5 rounded-full shrink-0 border border-white/25"
                  style={{ backgroundColor: f.colorHex }}
                />
                <span className="min-w-0">
                  <span className={`block text-[11px] font-semibold truncate ${selected ? "text-[#f7d46d]" : "text-[#f1ede5]"}`}>
                    {f.name}
                  </span>
                  <span className="block text-[9px] uppercase tracking-wider font-mono text-[#747a7c]">
                    {f.textureEffect} · {f.glossGu ?? "?"} GU
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="p-4 pt-3 border-t border-white/[0.06] shrink-0 flex items-center gap-3">
          <span
            className="h-8 w-8 rounded-md shrink-0 border border-white/25"
            style={{ backgroundColor: selectedPreset.colorHex }}
          />
          <div className="min-w-0 flex-1">
            <span className="block text-[12px] font-bold text-[#f1ede5] truncate">{selectedPreset.name}</span>
            <span className="block text-[10px] text-[#a9adae] font-mono truncate">
              {(selectedPreset.costPerMeterCents / 100).toFixed(2)} €/m · {selectedPreset.warrantyYears} anos
            </span>
          </div>
          <Link
            href={quoteHref}
            className={buttonStyles({
              variant: "primary",
              size: "sm",
              className: "font-bold",
            })}
          >
            Orçamento
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </aside>
      </div>

      {filmsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#050606]/85 backdrop-blur-sm overflow-y-auto">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Gerir películas"
            className="relative w-full max-w-3xl rounded-[18px] bg-[#101314] border border-white/[0.12] p-6 shadow-[0_24px_60px_rgba(0,0,0,0.6)] my-8 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-4 border-b border-white/[0.08]">
              <h2 className="text-lg font-bold text-[#f1ede5]">Gerir películas</h2>
              <button
                type="button"
                onClick={() => setFilmsOpen(false)}
                className="p-1.5 rounded-lg text-[#8a9092] hover:text-[#f1ede5] hover:bg-white/[0.05] cursor-pointer"
                aria-label="Fechar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {filmFeedback && (
              <div
                className={`flex items-center gap-2 p-3 mt-4 rounded-md border text-xs ${
                  filmFeedback.tone === "success"
                    ? "bg-[#68a46b]/10 border-[#68a46b]/30 text-[#68a46b]"
                    : "bg-[#f05a50]/10 border-[#f05a50]/30 text-[#f05a50]"
                }`}
              >
                <span className="font-semibold">{filmFeedback.text}</span>
                <button
                  type="button"
                  onClick={() => setFilmFeedback(null)}
                  className="ml-auto p-1 rounded-sm hover:bg-white/5 cursor-pointer"
                  aria-label="Fechar aviso"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <form
              onSubmit={submitFilm}
              className="flex flex-col gap-3 py-4 border-b border-white/[0.08]"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]">Nome</span>
                  <input
                    type="text"
                    value={filmForm.name}
                    onChange={(e) => patchFilmForm({ name: e.target.value })}
                    required
                    className="rounded-md bg-[#0c0f10] border border-white/[0.1] px-3 py-2 text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]/60"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]">Marca</span>
                  <input
                    type="text"
                    value={filmForm.brand}
                    onChange={(e) => patchFilmForm({ brand: e.target.value })}
                    required
                    className="rounded-md bg-[#0c0f10] border border-white/[0.1] px-3 py-2 text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]/60"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]">SKU</span>
                  <input
                    type="text"
                    value={filmForm.sku}
                    onChange={(e) => patchFilmForm({ sku: e.target.value })}
                    placeholder="Opcional"
                    className="rounded-md bg-[#0c0f10] border border-white/[0.1] px-3 py-2 text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]/60"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]">Tipo</span>
                  <select
                    value={filmForm.type}
                    onChange={(e) => patchFilmForm({ type: e.target.value as FilmInput["type"] })}
                    className="rounded-md bg-[#0c0f10] border border-white/[0.1] px-3 py-2 text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]/60"
                  >
                    {FILM_TYPE_OPTIONS.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]">Acabamento</span>
                  <select
                    value={filmForm.textureEffect}
                    onChange={(e) => patchFilmForm({ textureEffect: e.target.value as FilmInput["textureEffect"] })}
                    className="rounded-md bg-[#0c0f10] border border-white/[0.1] px-3 py-2 text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]/60"
                  >
                    {FILM_FINISH_OPTIONS.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]">Cor</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={filmForm.colorHex.slice(0, 7)}
                      onChange={(e) => patchFilmForm({ colorHex: e.target.value })}
                      aria-label="Selecionar cor"
                      className="h-9 w-12 shrink-0 rounded-md border border-white/[0.1] bg-[#0c0f10] cursor-pointer"
                    />
                    <input
                      type="text"
                      value={filmForm.colorHex}
                      onChange={(e) => patchFilmForm({ colorHex: e.target.value })}
                      placeholder="#RRGGBB"
                      className="flex-1 min-w-0 rounded-md bg-[#0c0f10] border border-white/[0.1] px-3 py-2 text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]/60"
                    />
                  </div>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]">Brilho GU</span>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={filmForm.glossGu}
                    onChange={(e) => patchFilmForm({ glossGu: e.target.value })}
                    className="rounded-md bg-[#0c0f10] border border-white/[0.1] px-3 py-2 text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]/60"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]">Metálico</span>
                  <input
                    type="number"
                    min={0}
                    max={1}
                    step={0.01}
                    value={filmForm.metallic}
                    onChange={(e) => patchFilmForm({ metallic: e.target.value })}
                    className="rounded-md bg-[#0c0f10] border border-white/[0.1] px-3 py-2 text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]/60"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]">Granulação</span>
                  <input
                    type="number"
                    min={0}
                    max={3}
                    step={0.1}
                    value={filmForm.flakeScale}
                    onChange={(e) => patchFilmForm({ flakeScale: e.target.value })}
                    className="rounded-md bg-[#0c0f10] border border-white/[0.1] px-3 py-2 text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]/60"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]">Custo por metro (€)</span>
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    value={filmForm.costPerMeter}
                    onChange={(e) => patchFilmForm({ costPerMeter: e.target.value })}
                    className="rounded-md bg-[#0c0f10] border border-white/[0.1] px-3 py-2 text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]/60"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]">Garantia (anos)</span>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={filmForm.warrantyYears}
                    onChange={(e) => patchFilmForm({ warrantyYears: e.target.value })}
                    className="rounded-md bg-[#0c0f10] border border-white/[0.1] px-3 py-2 text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]/60"
                  />
                </label>
                <label className="flex items-center gap-2 sm:pt-5">
                  <input
                    type="checkbox"
                    checked={filmForm.active}
                    onChange={(e) => patchFilmForm({ active: e.target.checked })}
                    className="h-4 w-4 accent-[#d3a548]"
                  />
                  <span className="text-xs font-semibold text-[#f1ede5]">Ativo</span>
                </label>
              </div>

              {filmError && <p className="text-xs text-[#f05a50]">{filmError}</p>}

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={savingFilm}
                  className={buttonStyles({ variant: "primary", size: "sm" })}
                >
                  {editingFilmId ? "Guardar alterações" : "Criar"}
                </button>
                {editingFilmId && (
                  <button
                    type="button"
                    disabled={savingFilm}
                    onClick={() => {
                      setEditingFilmId(null);
                      setFilmForm(EMPTY_FILM_FORM);
                      setFilmError(null);
                    }}
                    className={buttonStyles({ variant: "ghost", size: "sm" })}
                  >
                    Cancelar edição
                  </button>
                )}
              </div>
            </form>

            <div className="pt-4 flex flex-col gap-2">
              {presets.map((film) => (
                <div
                  key={film.id}
                  className="flex items-center gap-2 rounded-md border border-white/[0.08] bg-white/[0.02] px-3 py-2"
                >
                  <span
                    className="h-6 w-6 rounded-full shrink-0 border border-white/25"
                    style={{ backgroundColor: film.colorHex }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#f1ede5] truncate">
                        {film.brand} · {film.name}
                      </span>
                      {film.active === false && (
                        <Badge variant="danger" className="text-[10px]">
                          Inativa
                        </Badge>
                      )}
                    </div>
                    <span className="block text-[10px] text-[#8a9092] font-mono truncate">
                      {(film.costPerMeterCents / 100).toFixed(2)} €/m · {film.warrantyYears} anos
                    </span>
                  </div>
                  {confirmDeleteFilmId === film.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={confirmDeleteFilm}
                        disabled={savingFilm}
                        className={buttonStyles({ variant: "danger", size: "sm" })}
                      >
                        Eliminar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteFilmId(null)}
                        disabled={savingFilm}
                        className={buttonStyles({ variant: "ghost", size: "sm" })}
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditFilm(film)}
                        className="p-1.5 rounded-md text-[#8a9092] hover:text-[#f1ede5] hover:bg-white/[0.06] cursor-pointer"
                        title="Editar película"
                        aria-label="Editar película"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleFilmActive(film)}
                        disabled={savingFilm}
                        className="p-1.5 rounded-md text-[#8a9092] hover:text-[#d3a548] hover:bg-white/[0.06] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        title={film.active === false ? "Reativar película" : "Desativar película"}
                        aria-label={film.active === false ? "Reativar película" : "Desativar película"}
                      >
                        {film.active === false ? (
                          <RotateCcw className="h-4 w-4" />
                        ) : (
                          <Power className="h-4 w-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteFilmId(film.id)}
                        disabled={savingFilm}
                        className="p-1.5 rounded-md text-[#8a9092] hover:text-[#f05a50] hover:bg-white/[0.06] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        title="Eliminar película"
                        aria-label="Eliminar película"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
