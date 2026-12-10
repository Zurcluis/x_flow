"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Film,
  Heart,
  Image as ImageIcon,
  Pencil,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wand2,
} from "lucide-react";
import {
  SOCIAL_PILLAR_LABELS,
  SOCIAL_STATUS_LABELS,
  type SocialPostRecord,
} from "@/domains/marketing/types";
import { cn } from "@/lib/utils";

interface StoriesPreviewSectionProps {
  posts: SocialPostRecord[];
  username: string;
  avatarUrl: string | null;
  initialStoryId?: string | null;
  onEditStory: (post: SocialPostRecord) => void;
  onMarkPublished: (post: SocialPostRecord) => void;
  onCreateStory: () => void;
  onOpenInStudio?: (post: SocialPostRecord, slideIndex: number) => void;
}

type StoryFilter = "all" | "with-media" | "video-idea";

const STATUS_DOT: Record<SocialPostRecord["status"], string> = {
  idea: "bg-zinc-400",
  production: "bg-sky-400",
  ready: "bg-emerald-400",
  scheduled: "bg-[#f7d46d]",
  published: "bg-white",
};

function formatShortDatePt(dateStr: string | null): string {
  if (!dateStr) return "Sem data";
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}`;
}

export function StoriesPreviewSection({
  posts,
  username,
  avatarUrl,
  initialStoryId = null,
  onEditStory,
  onMarkPublished,
  onCreateStory,
  onOpenInStudio,
}: StoriesPreviewSectionProps) {
  const allStories = useMemo(() => {
    return posts
      .filter((p) => p.format === "story")
      .sort((a, b) => {
        const d = (a.scheduledFor ?? "9999-99-99").localeCompare(b.scheduledFor ?? "9999-99-99");
        if (d !== 0) return d;
        const t = (a.scheduledTime ?? "99:99").localeCompare(b.scheduledTime ?? "99:99");
        if (t !== 0) return t;
        return a.title.localeCompare(b.title);
      });
  }, [posts]);

  const withMediaCount = useMemo(
    () => allStories.filter((s) => s.mediaItems.length > 0).length,
    [allStories]
  );
  const videoCount = allStories.length - withMediaCount;

  const [filter, setFilter] = useState<StoryFilter>("all");
  const filteredStories = useMemo(() => {
    if (filter === "with-media") return allStories.filter((s) => s.mediaItems.length > 0);
    if (filter === "video-idea") return allStories.filter((s) => s.mediaItems.length === 0);
    return allStories;
  }, [allStories, filter]);

  const [selectedStoryId, setSelectedStoryId] = useState<string | null>(
    () => initialStoryId ?? allStories[0]?.id ?? null
  );
  const [slideIndex, setSlideIndex] = useState(0);
  const [showSafeGuides, setShowSafeGuides] = useState(false);

  const activeIndex = useMemo(() => {
    if (filteredStories.length === 0) return -1;
    const found = filteredStories.findIndex((s) => s.id === selectedStoryId);
    return found >= 0 ? found : 0;
  }, [filteredStories, selectedStoryId]);

  const activeStory = activeIndex >= 0 ? filteredStories[activeIndex] : null;
  const totalSlides = activeStory ? Math.max(1, activeStory.mediaItems.length) : 1;
  const safeSlideIdx = Math.min(slideIndex, totalSlides - 1);
  const activeMedia = activeStory?.mediaItems[safeSlideIdx] ?? null;

  const selectStory = (storyId: string) => {
    setSelectedStoryId(storyId);
    setSlideIndex(0);
  };

  const stepBackward = () => {
    if (!activeStory) return;
    if (safeSlideIdx > 0) {
      setSlideIndex(safeSlideIdx - 1);
      return;
    }
    if (activeIndex > 0) {
      const prevStory = filteredStories[activeIndex - 1];
      setSelectedStoryId(prevStory.id);
      setSlideIndex(Math.max(0, prevStory.mediaItems.length - 1));
    }
  };

  const stepForward = () => {
    if (!activeStory) return;
    if (safeSlideIdx < totalSlides - 1) {
      setSlideIndex(safeSlideIdx + 1);
      return;
    }
    if (activeIndex < filteredStories.length - 1) {
      const nextStory = filteredStories[activeIndex + 1];
      setSelectedStoryId(nextStory.id);
      setSlideIndex(0);
    }
  };

  const handleDownloadSingleMedia = (story: SocialPostRecord, mediaIndex: number) => {
    const media = story.mediaItems[mediaIndex];
    if (!media) return;
    const a = document.createElement("a");
    a.href = media.dataUrl;
    const ext = media.mimeType.includes("png") ? "png" : media.mimeType.includes("webp") ? "webp" : "jpg";
    const slug = story.scheduledFor || story.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 28);
    a.download = `story-${slug}-op${mediaIndex + 1}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleDownloadStoryMedia = (story: SocialPostRecord) => {
    story.mediaItems.forEach((_, idx) => handleDownloadSingleMedia(story, idx));
  };

  if (allStories.length === 0) {
    return (
      <div className="rounded-2xl border border-white/[0.08] bg-[#0b0d0e] p-10 text-center space-y-3">
        <p className="text-base font-semibold text-[#f1ede5]">
          Ainda não existem Stories planeados.
        </p>
        <p className="text-xs text-[#8a9092] max-w-md mx-auto">
          Crie um Story no calendário mensal ou carregue o plano de dezembro para os pré-visualizar no formato vertical 9:16.
        </p>
        <button
          type="button"
          onClick={onCreateStory}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#d3a548] px-4 py-2 text-xs font-semibold text-[#050606] hover:bg-[#e1b75f] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Criar Story
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left/Center: Realistic 9:16 Instagram Story Viewer */}
      <div className="xl:col-span-5 flex flex-col items-center gap-3">
          {/* Quick Option / Slide Selector Pills */}
          {activeStory && activeStory.mediaItems.length > 1 ? (
            <div className="w-full max-w-[390px] flex flex-wrap items-center gap-1.5">
              {activeStory.mediaItems.map((m, idx) => {
                const shortLabel = m.alt?.split("·")[0]?.trim() || `Opção ${idx + 1}`;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSlideIndex(idx)}
                    className={cn(
                      "rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer",
                      idx === safeSlideIdx
                        ? "border-[#d3a548]/60 bg-[#1f1b14] text-[#f7d46d]"
                        : "border-white/[0.1] bg-[#0b0d0e] text-[#a9adae] hover:text-[#f1ede5]"
                    )}
                  >
                    {shortLabel}
                  </button>
                );
              })}
            </div>
          ) : null}

          <div className="w-full max-w-[390px] flex items-center justify-between gap-2">
          <div className="text-xs text-[#a9adae]">
            {activeStory ? (
              <span>
                Story <strong className="text-[#f1ede5]">{activeIndex + 1}/{filteredStories.length}</strong>
                {totalSlides > 1 ? ` · Slide ${safeSlideIdx + 1}/${totalSlides}` : ""}
              </span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => setShowSafeGuides((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer",
              showSafeGuides
                ? "border-[#d3a548]/50 bg-[#1f1b14] text-[#f7d46d]"
                : "border-white/[0.12] bg-[#0b0d0e] text-[#a9adae] hover:text-[#f1ede5]"
            )}
          >
            <Eye className="h-3.5 w-3.5" />
            Guias zona segura IG
          </button>
        </div>

        {/* 9:16 Phone Story Stage */}
        <div className="relative w-full max-w-[390px] aspect-[9/16] rounded-[28px] border border-white/[0.14] bg-[#050606] shadow-[0_24px_70px_rgba(0,0,0,0.7)] overflow-hidden select-none">
          {/* Background Image OR Editorial Video-Idea Fallback */}
          {activeMedia ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={activeMedia.dataUrl}
              alt={activeMedia.alt || activeStory?.title || "Story Instagram"}
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : activeStory ? (
            <div className="absolute inset-0 flex flex-col justify-center px-7 py-24 bg-gradient-to-br from-[#121513] via-[#0d0f0e] to-[#050606]">
              <div className="space-y-4">
                <span className="inline-flex items-center gap-1.5 rounded-md border border-purple-400/35 bg-purple-950/40 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-purple-200">
                  <Film className="h-3.5 w-3.5" />
                  Vídeo vertical 10–15s por captar
                </span>
                <h3 className="text-xl font-bold text-[#f1ede5] leading-snug">
                  {activeStory.hook || activeStory.title}
                </h3>
                <p className="text-xs text-[#c7cac2] leading-relaxed">
                  {activeStory.caption}
                </p>
                {activeStory.scriptNotes ? (
                  <div className="border-l-2 border-[#d3a548] pl-3 text-xs text-[#f7d46d]/90">
                    {activeStory.scriptNotes}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* Safe-Zone Guides Overlay (optional toggle) */}
          {showSafeGuides ? (
            <div className="pointer-events-none absolute inset-0 z-20">
              <div className="absolute inset-x-0 top-0 h-[11%] border-b border-dashed border-[#f7d46d]/70 bg-[#f7d46d]/10 flex items-end justify-center pb-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#f7d46d]">
                  Zona interface topo (210px)
                </span>
              </div>
              <div className="absolute inset-x-0 bottom-0 h-[10.5%] border-t border-dashed border-[#f7d46d]/70 bg-[#f7d46d]/10 flex items-start justify-center pt-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#f7d46d]">
                  Zona responder / DM (200px)
                </span>
              </div>
            </div>
          ) : null}

          {/* Simulated Instagram Top Progress + Avatar Header */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 px-3.5 pt-3 pb-8 bg-gradient-to-b from-black/75 via-black/30 to-transparent">
            <div className="flex items-center gap-1 mb-2.5">
              {Array.from({ length: totalSlides }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-[2.5px] flex-1 rounded-full bg-white/30 overflow-hidden"
                >
                  <div
                    className={cn(
                      "h-full rounded-full transition-all",
                      idx <= safeSlideIdx ? "w-full bg-white" : "w-0 bg-white"
                    )}
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="h-7 w-7 rounded-full border border-white/40 bg-[#101211] overflow-hidden flex items-center justify-center shrink-0">
                  {avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={avatarUrl}
                      alt={username}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-[10px] font-bold text-[#f7d46d]">XM</span>
                  )}
                </div>
                <span className="text-xs font-semibold text-white truncate drop-shadow">
                  {username}
                </span>
                {activeStory?.scheduledFor ? (
                  <span className="text-[11px] text-white/75 shrink-0">
                    {formatShortDatePt(activeStory.scheduledFor)}
                    {activeStory.scheduledTime ? ` · ${activeStory.scheduledTime}` : ""}
                  </span>
                ) : null}
              </div>

              <span className="rounded bg-black/55 border border-white/15 px-1.5 py-0.5 text-[10px] font-medium text-white/90">
                9:16
              </span>
            </div>
          </div>

          {/* Left/Right Tap Navigation Zones */}
          <button
            type="button"
            onClick={stepBackward}
            disabled={activeIndex <= 0 && safeSlideIdx === 0}
            aria-label="Slide ou Story anterior"
            className="absolute inset-y-16 left-0 w-1/3 z-10 cursor-pointer disabled:cursor-default focus:outline-none"
          />
          <button
            type="button"
            onClick={stepForward}
            disabled={activeIndex >= filteredStories.length - 1 && safeSlideIdx >= totalSlides - 1}
            aria-label="Slide ou Story seguinte"
            className="absolute inset-y-16 right-0 w-2/3 z-10 cursor-pointer disabled:cursor-default focus:outline-none"
          />

          {/* Simulated Instagram Bottom Reply Chrome */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 px-3.5 pb-3.5 pt-8 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex items-center gap-2.5">
            <div className="flex-1 rounded-full border border-white/30 bg-black/35 px-3.5 py-1.5 text-[11px] text-white/75">
              Enviar mensagem...
            </div>
            <Heart className="h-5 w-5 text-white/85 shrink-0" />
            <Send className="h-5 w-5 text-white/85 shrink-0" />
          </div>
        </div>

        {/* Explicit Prev/Next Controls */}
          {/* Quick Option / Slide Selector Pills */}
          {activeStory && activeStory.mediaItems.length > 1 ? (
            <div className="w-full max-w-[390px] flex flex-wrap items-center gap-1.5">
              {activeStory.mediaItems.map((m, idx) => {
                const shortLabel = m.alt?.split("·")[0]?.trim() || `Opção ${idx + 1}`;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSlideIndex(idx)}
                    className={cn(
                      "rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer",
                      idx === safeSlideIdx
                        ? "border-[#d3a548]/60 bg-[#1f1b14] text-[#f7d46d]"
                        : "border-white/[0.1] bg-[#0b0d0e] text-[#a9adae] hover:text-[#f1ede5]"
                    )}
                  >
                    {shortLabel}
                  </button>
                );
              })}
            </div>
          ) : null}

          <div className="w-full max-w-[390px] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={stepBackward}
            disabled={activeIndex <= 0 && safeSlideIdx === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#0b0d0e] px-3 py-1.5 text-xs font-medium text-[#f1ede5] hover:border-[#d3a548]/50 disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
            Anterior
          </button>
          <span className="text-[11px] text-[#8a9092]">
            Clique nos lados da moldura para navegar
          </span>
          <button
            type="button"
            onClick={stepForward}
            disabled={activeIndex >= filteredStories.length - 1 && safeSlideIdx >= totalSlides - 1}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#0b0d0e] px-3 py-1.5 text-xs font-medium text-[#f1ede5] hover:border-[#d3a548]/50 disabled:opacity-40 cursor-pointer"
          >
            Seguinte
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Right Column: Story Queue Selector + Selected Details */}
      <div className="xl:col-span-7 space-y-5">
        {/* Header & Filter Pills */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#0b0d0e] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#f1ede5]">
                Sequência de Stories ({allStories.length})
              </h2>
              <p className="text-xs text-[#8a9092] mt-0.5">
                Pré-visualize o ritmo diário em 9:16, confirme margens dos stickers e descarregue as imagens.
              </p>
            </div>
            <button
              type="button"
              onClick={onCreateStory}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#d3a548] px-3 py-1.5 text-xs font-semibold text-[#050606] hover:bg-[#e1b75f] cursor-pointer shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Novo Story
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors cursor-pointer",
                filter === "all"
                  ? "border-[#d3a548]/45 bg-[#1f1b14] text-[#f7d46d]"
                  : "border-white/[0.1] bg-[#080a0b] text-[#a9adae] hover:text-[#f1ede5]"
              )}
            >
              Todos ({allStories.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter("with-media")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors cursor-pointer",
                filter === "with-media"
                  ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-200"
                  : "border-white/[0.1] bg-[#080a0b] text-[#a9adae] hover:text-[#f1ede5]"
              )}
            >
              <ImageIcon className="h-3.5 w-3.5" />
              Com imagem 9:16 ({withMediaCount})
            </button>
            <button
              type="button"
              onClick={() => setFilter("video-idea")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors cursor-pointer",
                filter === "video-idea"
                  ? "border-purple-400/40 bg-purple-950/40 text-purple-200"
                  : "border-white/[0.1] bg-[#080a0b] text-[#a9adae] hover:text-[#f1ede5]"
              )}
            >
              <Film className="h-3.5 w-3.5" />
              Vídeo por captar ({videoCount})
            </button>
          </div>

          {/* Story Selector Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[380px] overflow-y-auto pr-1">
            {filteredStories.map((story) => {
              const isSelected = activeStory?.id === story.id;
              const thumb = story.mediaItems[0]?.dataUrl ?? null;
              return (
                <button
                  key={story.id}
                  type="button"
                  onClick={() => selectStory(story.id)}
                  className={cn(
                    "w-full text-left rounded-xl border p-2.5 flex items-center gap-3 transition-colors cursor-pointer",
                    isSelected
                      ? "border-[#d3a548]/60 bg-[#1f1b14]/70"
                      : "border-white/[0.08] bg-[#080a0b] hover:border-white/20"
                  )}
                >
                  <div className="relative w-10 aspect-[9/16] rounded-md overflow-hidden border border-white/10 bg-[#101211] shrink-0 flex items-center justify-center">
                    {thumb ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={thumb}
                        alt={story.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Film className="h-4 w-4 text-purple-300" />
                    )}
                    {story.mediaItems.length > 1 ? (
                      <span className="absolute bottom-0.5 right-0.5 rounded bg-black/80 px-1 text-[9px] font-bold text-[#f7d46d]">
                        {story.mediaItems.length}
                      </span>
                    ) : null}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-[#f7d46d]">
                        {formatShortDatePt(story.scheduledFor)}
                        {story.scheduledTime ? ` · ${story.scheduledTime}` : ""}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#8a9092]">
                        <span className={cn("h-1.5 w-1.5 rounded-full", STATUS_DOT[story.status])} />
                        {SOCIAL_STATUS_LABELS[story.status]}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-[#f1ede5] line-clamp-2 leading-snug">
                      {story.title}
                    </p>
                    <p className="text-[11px] text-[#8a9092] truncate">
                      {story.mediaItems.length > 0
                        ? `${story.mediaItems.length} slide${story.mediaItems.length > 1 ? "s" : ""} 9:16`
                        : "Clipe de vídeo"} · {SOCIAL_PILLAR_LABELS[story.pillar]}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Story Action & Script Details */}
        {activeStory ? (
          <div className="rounded-2xl border border-white/[0.08] bg-[#0b0d0e] p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs text-[#d3a548] font-semibold">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    {formatShortDatePt(activeStory.scheduledFor)}
                    {activeStory.scheduledTime ? ` às ${activeStory.scheduledTime}` : ""} ·{" "}
                    {SOCIAL_PILLAR_LABELS[activeStory.pillar]}
                  </span>
                </div>
                <h3 className="text-base font-bold text-[#f1ede5]">{activeStory.title}</h3>
              </div>

              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs border",
                  activeStory.ownerConsent
                    ? "bg-emerald-950/50 border-emerald-500/30 text-emerald-300"
                    : "bg-amber-950/50 border-amber-500/30 text-amber-300"
                )}
              >
                {activeStory.ownerConsent ? (
                  <ShieldCheck className="h-3.5 w-3.5" />
                ) : (
                  <ShieldAlert className="h-3.5 w-3.5" />
                )}
                {activeStory.ownerConsent ? "Autorizado" : "Falta autorização"}
              </span>
            </div>

            {activeStory.hook ? (
              <div className="rounded-lg border border-white/[0.07] bg-[#080a0b] p-3">
                <p className="text-[10px] uppercase tracking-wider font-semibold text-[#d3a548] mb-1">
                  Gancho
                </p>
                <p className="text-sm text-[#f1ede5]">{activeStory.hook}</p>
              </div>
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg border border-white/[0.06] bg-[#080a0b] p-3 space-y-1">
                <p className="text-[10px] uppercase tracking-wider font-semibold text-[#8a9092]">
                  Notas de captação / Stickers
                </p>
                <p className="text-[#cfd2ca] leading-relaxed">
                  {activeStory.scriptNotes || "Sem notas."}
                </p>
              </div>
              <div className="rounded-lg border border-white/[0.06] bg-[#080a0b] p-3 space-y-1">
                <p className="text-[10px] uppercase tracking-wider font-semibold text-[#8a9092]">
                  CTA sugerido
                </p>
                <p className="text-[#f7d46d] font-medium">
                  {activeStory.cta || "Sem CTA definido."}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.08]">
              {activeStory.mediaItems.length > 0 ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleDownloadSingleMedia(activeStory, safeSlideIdx)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.14] bg-white/[0.06] px-3 py-2 text-xs font-medium text-[#f1ede5] hover:bg-white/[0.1] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Descarregar opção atual
                  </button>
                  {activeStory.mediaItems.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => handleDownloadStoryMedia(activeStory)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.03] px-3 py-2 text-xs font-medium text-[#a9adae] hover:text-[#f1ede5] hover:bg-white/[0.07] cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Descarregar todas ({activeStory.mediaItems.length})
                    </button>
                  ) : null}
                </>
              ) : null}

              <button
                type="button"
                onClick={() => onEditStory(activeStory)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#d3a548] px-3 py-2 text-xs font-semibold text-[#050606] hover:bg-[#e1b75f] cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
                Editar Story
              </button>

              {onOpenInStudio ? (
                <button
                  type="button"
                  onClick={() => onOpenInStudio(activeStory, safeSlideIdx)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#d3a548]/45 bg-[#1f1b14] px-3 py-2 text-xs font-semibold text-[#f7d46d] hover:bg-[#2a2419] cursor-pointer"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  {activeStory.mediaItems.length > 0
                    ? "Editar imagem no Estúdio"
                    : "Criar imagem no Estúdio"}
                </button>
              ) : null}

              {activeStory.status !== "published" ? (
                <button
                  type="button"
                  onClick={() => onMarkPublished(activeStory)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-3 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-950/70 cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  Marcar publicado
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
