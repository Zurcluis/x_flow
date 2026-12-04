"use client";

import React, { useMemo, useState, useTransition } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { generateWebsiteProjectCopyAction } from "@/app/actions/website-cms";
import { sanitizeSlug } from "@/domains/website-cms/validation";
import {
  WEBSITE_PROJECT_CATEGORIES,
  type WebsiteCmsAssetSummary,
  type WebsiteProjectCategory,
  type WebsiteProjectConfig,
  type WebsiteProjectsSectionConfig,
} from "@/domains/website-cms/types";
import { WebsiteImageField } from "./WebsiteImageField";

interface ProjectsManagerTabProps {
  section: WebsiteProjectsSectionConfig;
  projects: WebsiteProjectConfig[];
  assets: WebsiteCmsAssetSummary[];
  siteBaseUrl: string | null;
  onAssetUploaded: (asset: WebsiteCmsAssetSummary) => void;
  onSectionChange: (next: WebsiteProjectsSectionConfig) => void;
  onProjectsChange: (next: WebsiteProjectConfig[]) => void;
}

export function ProjectsManagerTab({
  section,
  projects,
  assets,
  siteBaseUrl,
  onAssetUploaded,
  onSectionChange,
  onProjectsChange,
}: ProjectsManagerTabProps) {
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState<WebsiteProjectCategory | "Todos">("Todos");
  const [selectedSlug, setSelectedSlug] = useState<string>(projects[0]?.slug ?? "");

  const [createOpen, setCreateOpen] = useState(false);
  const [draftVehicle, setDraftVehicle] = useState("");
  const [draftFinish, setDraftFinish] = useState("");
  const [draftNotes, setDraftNotes] = useState("");
  const [draftCategories, setDraftCategories] = useState<WebsiteProjectCategory[]>(["PPF"]);
  const [draftFeatured, setDraftFeatured] = useState(false);
  const [draftImage, setDraftImage] = useState(() => ({
    src: assets[0]?.url || "/images/projects/corvette-z06/cover.webp",
    width: 1600,
    height: 1680,
    alt: "Fotografia de trabalho realizado na X-Motion",
  }));
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [isGenerating, startGenerating] = useTransition();

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (catFilter !== "Todos" && !p.categories.includes(catFilter)) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q)
      );
    });
  }, [projects, search, catFilter]);

  const activeProject =
    projects.find((p) => p.slug === selectedSlug) ?? projects[0] ?? null;

  function updateProject(slug: string, patch: Partial<WebsiteProjectConfig>) {
    onProjectsChange(
      projects.map((p) => (p.slug === slug ? { ...p, ...patch } : p))
    );
  }

  function moveProject(slug: string, dir: -1 | 1) {
    const idx = projects.findIndex((p) => p.slug === slug);
    const nextIdx = idx + dir;
    if (idx < 0 || nextIdx < 0 || nextIdx >= projects.length) return;
    const copy = [...projects];
    const [removed] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, removed);
    onProjectsChange(copy);
  }

  function openNewProjectComposer() {
    setAiError(null);
    setAiNote(null);
    setDraftVehicle("");
    setDraftFinish("");
    setDraftNotes("");
    setDraftCategories(["PPF"]);
    setDraftFeatured(false);
    setDraftImage({
      src: assets[0]?.url || "/images/projects/corvette-z06/cover.webp",
      width: 1600,
      height: 1680,
      alt: "Fotografia de trabalho realizado na X-Motion",
    });
    setCreateOpen(true);
  }

  function handleCreateProjectWithAi(event: React.FormEvent) {
    event.preventDefault();
    setAiError(null);
    setAiNote(null);

    if (draftVehicle.trim().length < 2) {
      setAiError("Indica o modelo da viatura ou nome do trabalho (ex.: Porsche 911 GT3).");
      return;
    }

    startGenerating(async () => {
      const res = await generateWebsiteProjectCopyAction({
        vehicle: draftVehicle.trim(),
        finishOrColor: draftFinish.trim() || undefined,
        categories: draftCategories,
        notes: draftNotes.trim() || undefined,
        existingSlugs: projects.map((p) => p.slug),
      });

      if (!res.ok) {
        setAiError(res.error);
        return;
      }

      const { copy } = res;
      const created: WebsiteProjectConfig = {
        slug: copy.slug,
        title: copy.title,
        subtitle: copy.subtitle,
        tag: copy.tag,
        image: draftImage.src,
        width: draftImage.width,
        height: draftImage.height,
        alt: copy.alt,
        categories: draftCategories,
        description: copy.description,
        gallery: [
          {
            src: draftImage.src,
            width: draftImage.width,
            height: draftImage.height,
            alt: copy.alt,
          },
        ],
        featured: draftFeatured,
        visible: true,
      };

      onProjectsChange([created, ...projects]);
      setSelectedSlug(created.slug);
      setCatFilter("Todos");
      setSearch("");
      setCreateOpen(false);
      setAiNote(
        copy.source === "gemini"
          ? `Copy gerada com IA para "${created.title}". Revê e clica em "Guardar e Publicar".`
          : `Copy editorial criada para "${created.title}". Podes ajustar antes de publicar.`
      );
    });
  }

  function handleRegenerateActiveProjectCopy() {
    if (!activeProject) return;
    setAiError(null);
    setAiNote(null);

    startGenerating(async () => {
      const res = await generateWebsiteProjectCopyAction({
        vehicle: activeProject.title,
        finishOrColor: activeProject.subtitle,
        categories: activeProject.categories,
        existingSlugs: projects.filter((p) => p.slug !== activeProject.slug).map((p) => p.slug),
      });

      if (!res.ok) {
        setAiError(res.error);
        return;
      }

      const { copy } = res;
      updateProject(activeProject.slug, {
        title: copy.title,
        subtitle: copy.subtitle,
        tag: copy.tag,
        alt: copy.alt,
        description: copy.description,
      });
      setAiNote(
        copy.source === "gemini"
          ? `Copy atualizada com IA para "${copy.title}".`
          : `Copy editorial atualizada para "${copy.title}".`
      );
    });
  }

  function deleteProject(slug: string) {
    if (projects.length <= 1) return;
    const next = projects.filter((p) => p.slug !== slug);
    onProjectsChange(next);
    if (selectedSlug === slug) {
      setSelectedSlug(next[0]?.slug ?? "");
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-white/[0.08] bg-[#121518] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#f1ede5]">
              Secção &ldquo;Seleção X-Motion&rdquo; (Página Inicial &amp; Portfólio)
            </h3>
            <p className="text-xs text-[#8a9092]">
              Os projetos marcados com estrela ★ aparecem em destaque na página inicial.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-[#d8dad6] cursor-pointer">
            <input
              type="checkbox"
              checked={section.enabled}
              onChange={(e) => onSectionChange({ ...section, enabled: e.target.checked })}
              className="accent-[#d3a548]"
            />
            Secção ativa na página inicial
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] text-[#8a9092] mb-1">Eyebrow</label>
            <input
              type="text"
              value={section.eyebrow}
              onChange={(e) => onSectionChange({ ...section, eyebrow: e.target.value })}
              className="w-full rounded border border-white/10 bg-[#090b0c] px-3 py-1.5 text-xs text-[#f1ede5]"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#8a9092] mb-1">Título linha 1</label>
            <input
              type="text"
              value={section.titleLine1}
              onChange={(e) => onSectionChange({ ...section, titleLine1: e.target.value })}
              className="w-full rounded border border-white/10 bg-[#090b0c] px-3 py-1.5 text-xs text-[#f1ede5]"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#8a9092] mb-1">Título destaque (dourado)</label>
            <input
              type="text"
              value={section.titleEmphasis}
              onChange={(e) => onSectionChange({ ...section, titleEmphasis: e.target.value })}
              className="w-full rounded border border-white/10 bg-[#090b0c] px-3 py-1.5 text-xs text-[#f1ede5]"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#8a9092] mb-1">Subtítulo linha 1</label>
            <input
              type="text"
              value={section.descriptionLine1}
              onChange={(e) => onSectionChange({ ...section, descriptionLine1: e.target.value })}
              className="w-full rounded border border-white/10 bg-[#090b0c] px-3 py-1.5 text-xs text-[#f1ede5]"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#8a9092] mb-1">Subtítulo linha 2</label>
            <input
              type="text"
              value={section.descriptionLine2}
              onChange={(e) => onSectionChange({ ...section, descriptionLine2: e.target.value })}
              className="w-full rounded border border-white/10 bg-[#090b0c] px-3 py-1.5 text-xs text-[#f1ede5]"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#8a9092] mb-1">Texto botão &ldquo;Ver todos&rdquo;</label>
            <input
              type="text"
              value={section.viewAllLabel}
              onChange={(e) => onSectionChange({ ...section, viewAllLabel: e.target.value })}
              className="w-full rounded border border-white/10 bg-[#090b0c] px-3 py-1.5 text-xs text-[#f1ede5]"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-5 items-start">
        {/* Lista lateral de projetos */}
        <div className="rounded-xl border border-white/[0.08] bg-[#121518] p-3 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#d3a548]">
              Projetos ({projects.length})
            </span>
            <button
              type="button"
              onClick={openNewProjectComposer}
              className="inline-flex items-center gap-1 rounded-md bg-[#d3a548] px-2.5 py-1.5 text-xs font-semibold text-[#0b0d0e] hover:bg-[#e1b960]"
            >
              <Plus className="h-3.5 w-3.5" />
              Novo Projeto
            </button>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#8a9092]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Pesquisar projeto..."
              className="w-full rounded-md border border-white/10 bg-[#090b0c] pl-8 pr-3 py-1.5 text-xs text-[#f1ede5]"
            />
          </div>

          <div className="flex flex-wrap gap-1">
            {(["Todos", ...WEBSITE_PROJECT_CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`rounded-full px-2.5 py-1 text-[11px] transition-colors ${
                  catFilter === cat
                    ? "bg-[#d3a548] text-[#0b0d0e] font-semibold"
                    : "bg-white/[0.05] text-[#a9adae] hover:bg-white/[0.1]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="max-h-[560px] overflow-y-auto space-y-1.5 pr-1">
            {filtered.map((project) => {
              const selected = activeProject?.slug === project.slug;
              const imgSrc =
                project.image.startsWith("/") &&
                !project.image.startsWith("/api/") &&
                siteBaseUrl
                  ? `${siteBaseUrl}${project.image}`
                  : project.image;

              return (
                <div
                  key={project.slug}
                  className={`flex items-center gap-2 rounded-lg border p-2 transition-colors ${
                    selected
                      ? "border-[#d3a548]/60 bg-[#1f1b14]"
                      : "border-white/[0.06] bg-[#0b0d0e] hover:border-white/20"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedSlug(project.slug)}
                    className="flex flex-1 min-w-0 items-center gap-2.5 text-left"
                  >
                    <div className="h-11 w-11 shrink-0 overflow-hidden rounded border border-white/10 bg-black/50">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={imgSrc} alt={project.title} className="h-full w-full object-cover" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-[#f1ede5]">
                        {project.title}
                      </p>
                      <p className="truncate text-[11px] text-[#8a9092]">
                        {project.categories.join(" · ")}
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      title={project.featured ? "Remover destaque da Home" : "Destacar na Home"}
                      onClick={() => updateProject(project.slug, { featured: !project.featured })}
                      className={`rounded p-1 ${
                        project.featured ? "text-[#f7d46d]" : "text-[#5f6567] hover:text-[#a9adae]"
                      }`}
                    >
                      <Star className="h-3.5 w-3.5" fill={project.featured ? "currentColor" : "none"} />
                    </button>
                    <button
                      type="button"
                      title={project.visible ? "Ocultar projeto" : "Mostrar projeto"}
                      onClick={() => updateProject(project.slug, { visible: !project.visible })}
                      className={`rounded p-1 ${
                        project.visible ? "text-emerald-400" : "text-[#5f6567]"
                      }`}
                    >
                      {project.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Painel de criação assistida por IA ou Editor do projeto selecionado */}
        <div className="space-y-4">
          {aiError ? (
            <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-950/30 px-3.5 py-2.5 text-xs text-red-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
              <span>{aiError}</span>
            </div>
          ) : null}

          {aiNote ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[#d3a548]/35 bg-[#1f1b14] px-3.5 py-2.5 text-xs text-[#f7d46d]">
              <span className="flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                {aiNote}
              </span>
              <button
                type="button"
                onClick={() => setAiNote(null)}
                className="text-[#a9adae] hover:text-white"
                aria-label="Fechar aviso"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}

          {createOpen ? (
            <form
              onSubmit={handleCreateProjectWithAi}
              className="rounded-xl border border-[#d3a548]/40 bg-[#121518] p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#d3a548]">
                    <Sparkles className="h-3.5 w-3.5" />
                    Novo Projeto · Copy Automática
                  </span>
                  <h4 className="mt-1 text-base font-semibold text-[#f1ede5]">
                    Indica os dados essenciais — eu crio a copy completa do projeto
                  </h4>
                  <p className="text-xs text-[#8a9092]">
                    Gero título, subtítulo, etiqueta, URL, texto alternativo da foto e descrição editorial no estilo X-Motion.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded border border-white/10 p-1.5 text-[#a9adae] hover:bg-white/5 hover:text-white"
                  aria-label="Cancelar novo projeto"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] text-[#8a9092] mb-1">
                    Viatura / Nome do trabalho *
                  </label>
                  <input
                    type="text"
                    required
                    value={draftVehicle}
                    onChange={(e) => setDraftVehicle(e.target.value)}
                    placeholder="Ex.: Porsche 911 GT3 RS, BMW M3 Touring..."
                    className="w-full rounded border border-white/10 bg-[#090b0c] px-3 py-2 text-xs text-[#f1ede5]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#8a9092] mb-1">
                    Cor / Acabamento / Zona aplicada
                  </label>
                  <input
                    type="text"
                    value={draftFinish}
                    onChange={(e) => setDraftFinish(e.target.value)}
                    placeholder="Ex.: Verde mate · Full PPF, Chrome Delete preto brilho..."
                    className="w-full rounded border border-white/10 bg-[#090b0c] px-3 py-2 text-xs text-[#f1ede5]"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-[11px] text-[#8a9092]">
                  Categorias e Secções onde vai aparecer
                </span>
                <div className="flex flex-wrap gap-2">
                  {WEBSITE_PROJECT_CATEGORIES.map((cat) => {
                    const checked = draftCategories.includes(cat);
                    return (
                      <label
                        key={cat}
                        className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs cursor-pointer ${
                          checked
                            ? "border-[#d3a548] bg-[#1f1b14] text-[#f7d46d]"
                            : "border-white/10 bg-[#090b0c] text-[#a9adae]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = checked
                              ? draftCategories.filter((c) => c !== cat)
                              : [...draftCategories, cat];
                            if (next.length > 0) setDraftCategories(next);
                          }}
                          className="accent-[#d3a548]"
                        />
                        {cat}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">
                  Notas para a copy <span className="text-[#5f6567]">(opcional)</span>
                </label>
                <textarea
                  rows={2}
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  placeholder="Ex.: Aplicação integral com proteção das óticas e consola interior."
                  className="w-full rounded border border-white/10 bg-[#090b0c] px-3 py-2 text-xs text-[#f1ede5]"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-[#d8dad6] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftFeatured}
                  onChange={(e) => setDraftFeatured(e.target.checked)}
                  className="accent-[#d3a548]"
                />
                Colocar já em destaque na página inicial (Seleção X-Motion)
              </label>

              <WebsiteImageField
                compact
                label="Fotografia de Capa (sem marca de água; tapar matrícula com placa X-Motion)"
                src={draftImage.src}
                alt={draftImage.alt}
                width={draftImage.width}
                height={draftImage.height}
                assets={assets}
                siteBaseUrl={siteBaseUrl}
                onAssetUploaded={onAssetUploaded}
                onChange={setDraftImage}
              />

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-md border border-white/10 px-3.5 py-2 text-xs text-[#a9adae] hover:bg-white/5"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isGenerating}
                  className="inline-flex items-center gap-2 rounded-md bg-[#d3a548] px-4 py-2 text-xs font-semibold text-[#0b0d0e] hover:bg-[#e1b960] disabled:opacity-60"
                >
                  {isGenerating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  {isGenerating ? "A escrever copy…" : "Criar projeto com copy IA"}
                </button>
              </div>
            </form>
          ) : null}

          {activeProject ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#121518] p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div>
                  <h4 className="text-base font-semibold text-[#f1ede5]">{activeProject.title}</h4>
                  <p className="text-xs text-[#8a9092]">/projetos/{activeProject.slug}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={handleRegenerateActiveProjectCopy}
                    className="inline-flex items-center gap-1.5 rounded border border-[#d3a548]/40 bg-[#1f1b14] px-2.5 py-1 text-xs font-medium text-[#f7d46d] hover:bg-[#2a2419] disabled:opacity-50"
                  >
                    {isGenerating ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    Gerar copy com IA
                  </button>
                  <button
                    type="button"
                    onClick={() => moveProject(activeProject.slug, -1)}
                    className="inline-flex items-center gap-1 rounded border border-white/10 px-2.5 py-1 text-xs text-[#d8dad6] hover:bg-white/5"
                  >
                    <ArrowUp className="h-3.5 w-3.5" /> Subir
                  </button>
                  <button
                    type="button"
                    onClick={() => moveProject(activeProject.slug, 1)}
                    className="inline-flex items-center gap-1 rounded border border-white/10 px-2.5 py-1 text-xs text-[#d8dad6] hover:bg-white/5"
                  >
                    <ArrowDown className="h-3.5 w-3.5" /> Descer
                  </button>
                  <button
                    type="button"
                    disabled={projects.length <= 1}
                    onClick={() => deleteProject(activeProject.slug)}
                    className="inline-flex items-center gap-1 rounded border border-red-500/30 px-2.5 py-1 text-xs text-red-400 hover:bg-red-500/10 disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Eliminar
                  </button>
                </div>
              </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Título da viatura</label>
                <input
                  type="text"
                  value={activeProject.title}
                  onChange={(e) => updateProject(activeProject.slug, { title: e.target.value })}
                  className="w-full rounded border border-white/10 bg-[#090b0c] px-3 py-2 text-xs text-[#f1ede5]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Subtítulo (cor · serviço)</label>
                <input
                  type="text"
                  value={activeProject.subtitle}
                  onChange={(e) => updateProject(activeProject.slug, { subtitle: e.target.value })}
                  className="w-full rounded border border-white/10 bg-[#090b0c] px-3 py-2 text-xs text-[#f1ede5]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Etiqueta do cartão (Tag)</label>
                <input
                  type="text"
                  value={activeProject.tag}
                  onChange={(e) => updateProject(activeProject.slug, { tag: e.target.value })}
                  className="w-full rounded border border-white/10 bg-[#090b0c] px-3 py-2 text-xs text-[#f1ede5]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">URL Slug (único)</label>
                <input
                  type="text"
                  value={activeProject.slug}
                  onChange={(e) => {
                    const nextSlug = sanitizeSlug(e.target.value);
                    if (!nextSlug || projects.some((p) => p !== activeProject && p.slug === nextSlug)) return;
                    updateProject(activeProject.slug, { slug: nextSlug });
                    setSelectedSlug(nextSlug);
                  }}
                  className="w-full rounded border border-white/10 bg-[#090b0c] px-3 py-2 text-xs text-[#f1ede5]"
                />
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-[11px] text-[#8a9092]">Categorias e Secções onde aparece</span>
              <div className="flex flex-wrap gap-2">
                {WEBSITE_PROJECT_CATEGORIES.map((cat) => {
                  const checked = activeProject.categories.includes(cat);
                  return (
                    <label
                      key={cat}
                      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs cursor-pointer ${
                        checked
                          ? "border-[#d3a548] bg-[#1f1b14] text-[#f7d46d]"
                          : "border-white/10 bg-[#090b0c] text-[#a9adae]"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const next = checked
                            ? activeProject.categories.filter((c) => c !== cat)
                            : [...activeProject.categories, cat];
                          if (next.length > 0) {
                            updateProject(activeProject.slug, { categories: next });
                          }
                        }}
                        className="accent-[#d3a548]"
                      />
                      {cat}
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap gap-5">
              <label className="inline-flex items-center gap-2 text-xs text-[#d8dad6] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(activeProject.featured)}
                  onChange={(e) => updateProject(activeProject.slug, { featured: e.target.checked })}
                  className="accent-[#d3a548]"
                />
                Em destaque na página inicial (Seleção X-Motion)
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-[#d8dad6] cursor-pointer">
                <input
                  type="checkbox"
                  checked={activeProject.visible}
                  onChange={(e) => updateProject(activeProject.slug, { visible: e.target.checked })}
                  className="accent-[#d3a548]"
                />
                Visível no site público
              </label>
            </div>

            <div>
              <label className="block text-[11px] text-[#8a9092] mb-1">Descrição do projeto</label>
              <textarea
                rows={3}
                value={activeProject.description}
                onChange={(e) => updateProject(activeProject.slug, { description: e.target.value })}
                className="w-full rounded border border-white/10 bg-[#090b0c] px-3 py-2 text-xs text-[#f1ede5]"
              />
            </div>

            <WebsiteImageField
              label="Imagem de Capa do Projeto (sem marca de água; usar placa X-Motion nas matrículas)"
              src={activeProject.image}
              alt={activeProject.alt}
              width={activeProject.width}
              height={activeProject.height}
              assets={assets}
              siteBaseUrl={siteBaseUrl}
              onAssetUploaded={onAssetUploaded}
              onChange={(next) =>
                updateProject(activeProject.slug, {
                  image: next.src,
                  alt: next.alt,
                  width: next.width,
                  height: next.height,
                })
              }
            />

            <div className="space-y-3 border-t border-white/10 pt-4">
              <div className="flex items-center justify-between">
                <h5 className="text-xs font-semibold uppercase tracking-wider text-[#d3a548]">
                  Galeria do Projeto ({activeProject.gallery.length})
                </h5>
                <button
                  type="button"
                  onClick={() =>
                    updateProject(activeProject.slug, {
                      gallery: [
                        ...activeProject.gallery,
                        {
                          src: activeProject.image,
                          width: activeProject.width,
                          height: activeProject.height,
                          alt: `${activeProject.title} — vista ${activeProject.gallery.length + 1}`,
                        },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 rounded border border-[#d3a548]/40 bg-[#1f1b14] px-2.5 py-1 text-xs text-[#f7d46d]"
                >
                  <Plus className="h-3.5 w-3.5" /> Adicionar foto
                </button>
              </div>

              <div className="space-y-3">
                {activeProject.gallery.map((img, gIdx) => (
                  <div key={`${activeProject.slug}-g-${gIdx}`} className="relative">
                    <div className="flex items-center justify-end gap-1 mb-1">
                      <button
                        type="button"
                        disabled={gIdx === 0}
                        onClick={() => {
                          const copy = [...activeProject.gallery];
                          const [item] = copy.splice(gIdx, 1);
                          copy.splice(gIdx - 1, 0, item);
                          updateProject(activeProject.slug, { gallery: copy });
                        }}
                        className="rounded px-1.5 py-0.5 text-[11px] text-[#a9adae] hover:bg-white/10 disabled:opacity-30"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={gIdx === activeProject.gallery.length - 1}
                        onClick={() => {
                          const copy = [...activeProject.gallery];
                          const [item] = copy.splice(gIdx, 1);
                          copy.splice(gIdx + 1, 0, item);
                          updateProject(activeProject.slug, { gallery: copy });
                        }}
                        className="rounded px-1.5 py-0.5 text-[11px] text-[#a9adae] hover:bg-white/10 disabled:opacity-30"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        disabled={activeProject.gallery.length <= 1}
                        onClick={() =>
                          updateProject(activeProject.slug, {
                            gallery: activeProject.gallery.filter((_, i) => i !== gIdx),
                          })
                        }
                        className="rounded px-2 py-0.5 text-[11px] text-red-400 hover:bg-red-500/10 disabled:opacity-30"
                      >
                        Remover
                      </button>
                    </div>
                    <WebsiteImageField
                      compact
                      label={`Fotografia ${gIdx + 1}`}
                      src={img.src}
                      alt={img.alt}
                      width={img.width}
                      height={img.height}
                      assets={assets}
                      siteBaseUrl={siteBaseUrl}
                      onAssetUploaded={onAssetUploaded}
                      onChange={(next) => {
                        const copy = [...activeProject.gallery];
                        copy[gIdx] = next;
                        updateProject(activeProject.slug, { gallery: copy });
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
