"use client";

import React, { useState, useTransition } from "react";
import { useUrlState } from "@/lib/url-state";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  Globe,
  HelpCircle,
  ImagePlus,
  Images,
  Layers,
  Loader2,
  MapPin,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Wrench,
} from "lucide-react";
import {
  deleteWebsiteCmsAssetAction,
  resetWebsiteCmsAction,
  saveWebsiteCmsAction,
  uploadWebsiteCmsAssetAction,
} from "@/app/actions/website-cms";
import { ProjectsManagerTab } from "@/components/xflow/website/ProjectsManagerTab";
import { WebsiteImageField } from "@/components/xflow/website/WebsiteImageField";
import type {
  WebsiteCmsAssetSummary,
  WebsiteCmsDocument,
  WebsiteCmsEnvelope,
} from "@/domains/website-cms/types";

type TabId =
  | "hero"
  | "services"
  | "projects"
  | "atelier"
  | "process_faq"
  | "contact"
  | "media";

const TABS: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "hero", label: "Secções & Hero", icon: Layers },
  { id: "services", label: "Serviços", icon: Wrench },
  { id: "projects", label: "Projetos", icon: Sparkles },
  { id: "atelier", label: "Sobre & Espaço", icon: Globe },
  { id: "process_faq", label: "Processo & FAQ", icon: HelpCircle },
  { id: "contact", label: "Contactos & Geral", icon: MapPin },
  { id: "media", label: "Biblioteca de Imagens", icon: Images },
];

export function WebsiteAdminView({
  initialEnvelope,
  initialAssets,
  siteBaseUrl,
}: {
  initialEnvelope: WebsiteCmsEnvelope;
  initialAssets: WebsiteCmsAssetSummary[];
  siteBaseUrl: string | null;
}) {
  const [doc, setDoc] = useState<WebsiteCmsDocument>(initialEnvelope.document);
  const [version, setVersion] = useState<number>(initialEnvelope.version);
  const [updatedAt, setUpdatedAt] = useState<string | null>(initialEnvelope.updatedAt);
  const [assets, setAssets] = useState<WebsiteCmsAssetSummary[]>(initialAssets);
  const [activeTab, setActiveTab] = useUrlState<TabId>("tab", "hero");
  const [dirty, setDirty] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [status, setStatus] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [isSaving, startSaving] = useTransition();
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);

  function updateDoc(updater: (prev: WebsiteCmsDocument) => WebsiteCmsDocument) {
    setDoc((prev) => updater(prev));
    setDirty(true);
    setStatus(null);
  }

  function handleAssetUploaded(asset: WebsiteCmsAssetSummary) {
    setAssets((prev) => [asset, ...prev]);
  }

  function handleSave() {
    setStatus(null);
    startSaving(async () => {
      const res = await saveWebsiteCmsAction(doc);
      if (!res.ok) {
        setStatus({ type: "error", text: res.error });
        return;
      }
      setDoc(res.envelope.document);
      setVersion(res.envelope.version);
      setUpdatedAt(res.envelope.updatedAt);
      setDirty(false);
      setStatus({
        type: "success",
        text: res.siteRevalidated
          ? `Alterações guardadas (v${res.envelope.version}) e publicadas no site em direto.`
          : `Alterações guardadas (v${res.envelope.version}).`,
      });
    });
  }

  function handleReset() {
    setConfirmReset(false);
    setStatus(null);
    startSaving(async () => {
      const res = await resetWebsiteCmsAction();
      if (!res.ok) {
        setStatus({ type: "error", text: res.error });
        return;
      }
      setDoc(res.envelope.document);
      setVersion(res.envelope.version);
      setUpdatedAt(res.envelope.updatedAt);
      setDirty(false);
      setStatus({
        type: "success",
        text: "Conteúdos repostos para os valores originais do site.",
      });
    });
  }

  async function handleBulkMediaUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;

    setIsUploadingMedia(true);
    setStatus(null);
    try {
      for (const file of files.slice(0, 8)) {
        if (!file.type.startsWith("image/")) continue;
        const objectUrl = URL.createObjectURL(file);
        try {
          const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const el = new window.Image();
            el.onload = () => resolve(el);
            el.onerror = () => reject(new Error(`Falha ao ler ${file.name}`));
            el.src = objectUrl;
          });
          const scale = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight, 1));
          const width = Math.max(1, Math.round(img.naturalWidth * scale));
          const height = Math.max(1, Math.round(img.naturalHeight * scale));
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) continue;
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL("image/webp", 0.9);
          const base64Data = dataUrl.split(",")[1] ?? "";
          const res = await uploadWebsiteCmsAssetAction({
            filename: `${file.name.replace(/\.\w+$/, "")}.webp`,
            mimeType: "image/webp",
            base64Data,
            width,
            height,
          });
          if (res.ok) handleAssetUploaded(res.asset);
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
      }
      setStatus({ type: "success", text: "Fotografias carregadas para a biblioteca do site." });
    } catch (err) {
      setStatus({
        type: "error",
        text: err instanceof Error ? err.message : "Erro ao carregar fotografias.",
      });
    } finally {
      setIsUploadingMedia(false);
    }
  }

  async function handleDeleteAsset(assetId: string) {
    const res = await deleteWebsiteCmsAssetAction(assetId);
    if (!res.ok) {
      setStatus({ type: "error", text: res.error });
      return;
    }
    setAssets((prev) => prev.filter((a) => a.id !== assetId));
  }

  const inputClass =
    "w-full rounded-md border border-white/10 bg-[#090b0c] px-3 py-2 text-xs text-[#f1ede5] focus:border-[#d3a548] focus:outline-none";

  return (
    <div className="min-h-screen bg-[#080a0b] text-[#f1ede5] p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Cabeçalho e barra de ações */}
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-[#101315] p-5">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#d3a548]">
            <Globe className="h-4 w-4" />
            Administração do Site Público
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#f1ede5]">
            Gestor do Site X-Motion
          </h1>
          <p className="mt-1 text-xs text-[#8a9092]">
            Edita todos os textos, secções visíveis, serviços, portfólio de projetos, FAQ, contactos e fotografias sem tocar em código.{" "}
            <span className="text-[#a9adae]">
              Versão v{version}
              {updatedAt
                ? ` · Última publicação ${new Date(updatedAt).toLocaleString("pt-PT")}`
                : " · A usar base de fábrica"}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {siteBaseUrl && (
            <a
              href={siteBaseUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-[#f1ede5] hover:bg-white/[0.08]"
            >
              Ver Site
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 px-3 py-2 text-xs text-[#a9adae] hover:bg-white/[0.05] hover:text-white disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Repor originais
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="inline-flex items-center gap-2 rounded-md bg-[#d3a548] px-4 py-2 text-xs font-semibold text-[#0b0d0e] shadow-md hover:bg-[#e1b960] disabled:opacity-60"
          >
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {dirty ? "Guardar e Publicar *" : "Guardar e Publicar"}
          </button>
        </div>
      </header>

      {confirmReset && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-950/30 p-4 text-xs">
          <span className="text-amber-200">
            Tens a certeza? Isto repõe todos os textos, secções e lista de projetos para os valores de fábrica (as imagens carregadas na Biblioteca mantêm-se).
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="rounded border border-white/15 px-3 py-1.5 text-[#d8dad6]"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="rounded bg-amber-500 px-3 py-1.5 font-semibold text-black"
            >
              Confirmar reposição
            </button>
          </div>
        </div>
      )}

      {status && (
        <div
          role="status"
          className={`flex items-center gap-2.5 rounded-lg border p-3.5 text-xs ${
            status.type === "success"
              ? "border-emerald-500/30 bg-emerald-950/30 text-emerald-200"
              : "border-red-500/30 bg-red-950/30 text-red-200"
          }`}
        >
          {status.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
          )}
          <span>{status.text}</span>
        </div>
      )}

      {/* Separadores */}
      <nav className="flex flex-wrap gap-1.5 border-b border-white/[0.08] pb-3" aria-label="Secções do Gestor do Site">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
                active
                  ? "bg-[#1f1b14] text-[#f7d46d] border border-[#d3a548]/50"
                  : "text-[#a9adae] hover:bg-white/[0.04] hover:text-[#f1ede5] border border-transparent"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* TAB 1: SECÇÕES & HERO */}
      {activeTab === "hero" && (
        <div className="space-y-6">
          <section className="rounded-xl border border-white/[0.08] bg-[#121518] p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-[#f1ede5]">
                Visibilidade das Secções da Página Inicial
              </h2>
              <p className="text-xs text-[#8a9092]">
                Ativa ou oculta cada bloco principal da página inicial conforme o que pretendes destacar.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { key: "hero", label: "00 · Hero (Topo)", checked: doc.hero.enabled, toggle: (v: boolean) => updateDoc((d) => ({ ...d, hero: { ...d.hero, enabled: v } })) },
                { key: "services", label: "01 · Serviços", checked: doc.services.enabled, toggle: (v: boolean) => updateDoc((d) => ({ ...d, services: { ...d.services, enabled: v } })) },
                { key: "projects", label: "02 · Seleção de Projetos", checked: doc.projectsSection.enabled, toggle: (v: boolean) => updateDoc((d) => ({ ...d, projectsSection: { ...d.projectsSection, enabled: v } })) },
                { key: "atelier", label: "04 · Sobre Nós / Espaço", checked: doc.atelier.enabled, toggle: (v: boolean) => updateDoc((d) => ({ ...d, atelier: { ...d.atelier, enabled: v } })) },
                { key: "process", label: "05 · Como Trabalhamos", checked: doc.process.enabled, toggle: (v: boolean) => updateDoc((d) => ({ ...d, process: { ...d.process, enabled: v } })) },
                { key: "faq", label: "06 · Perguntas Frequentes", checked: doc.faq.enabled, toggle: (v: boolean) => updateDoc((d) => ({ ...d, faq: { ...d.faq, enabled: v } })) },
                { key: "contact", label: "07 · Bloco de Contacto", checked: doc.contact.enabled, toggle: (v: boolean) => updateDoc((d) => ({ ...d, contact: { ...d.contact, enabled: v } })) },
              ].map((sec) => (
                <label
                  key={sec.key}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-xs cursor-pointer ${
                    sec.checked
                      ? "border-emerald-500/30 bg-emerald-950/20 text-[#f1ede5]"
                      : "border-white/10 bg-[#090b0c] text-[#8a9092]"
                  }`}
                >
                  <span>{sec.label}</span>
                  <input
                    type="checkbox"
                    checked={sec.checked}
                    onChange={(e) => sec.toggle(e.target.checked)}
                    className="accent-[#d3a548]"
                  />
                </label>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-white/[0.08] bg-[#121518] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#f1ede5]">Textos do Hero (Banner Principal)</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Eyebrow</label>
                <input
                  type="text"
                  value={doc.hero.eyebrow}
                  onChange={(e) => updateDoc((d) => ({ ...d, hero: { ...d.hero, eyebrow: e.target.value } }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Título Linha 1</label>
                <input
                  type="text"
                  value={doc.hero.headlineLine1}
                  onChange={(e) => updateDoc((d) => ({ ...d, hero: { ...d.hero, headlineLine1: e.target.value } }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Título Linha 2</label>
                <input
                  type="text"
                  value={doc.hero.headlineLine2}
                  onChange={(e) => updateDoc((d) => ({ ...d, hero: { ...d.hero, headlineLine2: e.target.value } }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Palavra em destaque (Dourado)</label>
                <input
                  type="text"
                  value={doc.hero.headlineEmphasis}
                  onChange={(e) => updateDoc((d) => ({ ...d, hero: { ...d.hero, headlineEmphasis: e.target.value } }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Botão Principal</label>
                <input
                  type="text"
                  value={doc.hero.primaryCtaLabel}
                  onChange={(e) => updateDoc((d) => ({ ...d, hero: { ...d.hero, primaryCtaLabel: e.target.value } }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Botão Secundário</label>
                <input
                  type="text"
                  value={doc.hero.secondaryCtaLabel}
                  onChange={(e) => updateDoc((d) => ({ ...d, hero: { ...d.hero, secondaryCtaLabel: e.target.value } }))}
                  className={inputClass}
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-[#8a9092] mb-1">Subtítulo do Hero</label>
              <textarea
                rows={2}
                value={doc.hero.subtitle}
                onChange={(e) => updateDoc((d) => ({ ...d, hero: { ...d.hero, subtitle: e.target.value } }))}
                className={inputClass}
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Faixa por baixo do Hero</label>
                <input
                  type="text"
                  value={doc.hero.brandLineText}
                  onChange={(e) => updateDoc((d) => ({ ...d, hero: { ...d.hero, brandLineText: e.target.value } }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Texto do link Instagram</label>
                <input
                  type="text"
                  value={doc.hero.brandLineInstagramLabel}
                  onChange={(e) => updateDoc((d) => ({ ...d, hero: { ...d.hero, brandLineInstagramLabel: e.target.value } }))}
                  className={inputClass}
                />
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-white/[0.08] bg-[#121518] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#f1ede5]">
                  Slides do Hero ({doc.hero.slides.length})
                </h2>
                <p className="text-xs text-[#8a9092]">
                  Usa fotografias limpas de alta resolução sem marca de água em sobreposição.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  updateDoc((d) => ({
                    ...d,
                    hero: {
                      ...d.hero,
                      slides: [
                        ...d.hero.slides,
                        {
                          id: `slide-${Date.now().toString(36)}`,
                          src: d.hero.slides[0]?.src ?? "/images/hero/lambo.webp",
                          width: 2200,
                          height: 1467,
                          alt: "Trabalho X-Motion",
                          title: "Novo Destaque",
                          finish: "PPF / Car Wrap",
                          position: "50% 50%",
                          visible: true,
                        },
                      ],
                    },
                  }))
                }
                className="inline-flex items-center gap-1 rounded bg-[#d3a548] px-3 py-1.5 text-xs font-semibold text-[#0b0d0e]"
              >
                <Plus className="h-3.5 w-3.5" /> Adicionar Slide
              </button>
            </div>

            <div className="space-y-4">
              {doc.hero.slides.map((slide, idx) => (
                <div
                  key={slide.id}
                  className="rounded-lg border border-white/10 bg-[#0b0d0e] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#d3a548]">
                      Slide {String(idx + 1).padStart(2, "0")} · {slide.title}
                    </span>
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 text-xs text-[#d8dad6]">
                        <input
                          type="checkbox"
                          checked={slide.visible}
                          onChange={(e) =>
                            updateDoc((d) => ({
                              ...d,
                              hero: {
                                ...d.hero,
                                slides: d.hero.slides.map((s, i) =>
                                  i === idx ? { ...s, visible: e.target.checked } : s
                                ),
                              },
                            }))
                          }
                          className="accent-[#d3a548]"
                        />
                        Ativo
                      </label>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() =>
                          updateDoc((d) => {
                            const copy = [...d.hero.slides];
                            const [item] = copy.splice(idx, 1);
                            copy.splice(idx - 1, 0, item);
                            return { ...d, hero: { ...d.hero, slides: copy } };
                          })
                        }
                        className="rounded border border-white/10 p-1 text-[#a9adae] disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === doc.hero.slides.length - 1}
                        onClick={() =>
                          updateDoc((d) => {
                            const copy = [...d.hero.slides];
                            const [item] = copy.splice(idx, 1);
                            copy.splice(idx + 1, 0, item);
                            return { ...d, hero: { ...d.hero, slides: copy } };
                          })
                        }
                        className="rounded border border-white/10 p-1 text-[#a9adae] disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={doc.hero.slides.length <= 1}
                        onClick={() =>
                          updateDoc((d) => ({
                            ...d,
                            hero: {
                              ...d.hero,
                              slides: d.hero.slides.filter((_, i) => i !== idx),
                            },
                          }))
                        }
                        className="rounded border border-red-500/30 p-1 text-red-400 disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] text-[#8a9092] mb-1">Nome do carro</label>
                      <input
                        type="text"
                        value={slide.title}
                        onChange={(e) =>
                          updateDoc((d) => ({
                            ...d,
                            hero: {
                              ...d.hero,
                              slides: d.hero.slides.map((s, i) =>
                                i === idx ? { ...s, title: e.target.value } : s
                              ),
                            },
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#8a9092] mb-1">Acabamento</label>
                      <input
                        type="text"
                        value={slide.finish}
                        onChange={(e) =>
                          updateDoc((d) => ({
                            ...d,
                            hero: {
                              ...d.hero,
                              slides: d.hero.slides.map((s, i) =>
                                i === idx ? { ...s, finish: e.target.value } : s
                              ),
                            },
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#8a9092] mb-1">Enquadramento (object-position)</label>
                      <input
                        type="text"
                        value={slide.position}
                        onChange={(e) =>
                          updateDoc((d) => ({
                            ...d,
                            hero: {
                              ...d.hero,
                              slides: d.hero.slides.map((s, i) =>
                                i === idx ? { ...s, position: e.target.value } : s
                              ),
                            },
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <WebsiteImageField
                    compact
                    label="Fotografia do Slide"
                    src={slide.src}
                    alt={slide.alt}
                    width={slide.width}
                    height={slide.height}
                    assets={assets}
                    siteBaseUrl={siteBaseUrl}
                    onAssetUploaded={handleAssetUploaded}
                    onChange={(next) =>
                      updateDoc((d) => ({
                        ...d,
                        hero: {
                          ...d.hero,
                          slides: d.hero.slides.map((s, i) =>
                            i === idx ? { ...s, ...next } : s
                          ),
                        },
                      }))
                    }
                  />
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: SERVIÇOS */}
      {activeTab === "services" && (
        <div className="space-y-6">
          <section className="rounded-xl border border-white/[0.08] bg-[#121518] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#f1ede5]">Cabeçalho da Secção de Serviços</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Eyebrow</label>
                <input
                  type="text"
                  value={doc.services.eyebrow}
                  onChange={(e) => updateDoc((d) => ({ ...d, services: { ...d.services, eyebrow: e.target.value } }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Título Linha 1</label>
                <input
                  type="text"
                  value={doc.services.titleLine1}
                  onChange={(e) => updateDoc((d) => ({ ...d, services: { ...d.services, titleLine1: e.target.value } }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Título Linha 2 (subordinada)</label>
                <input
                  type="text"
                  value={doc.services.titleLine2}
                  onChange={(e) => updateDoc((d) => ({ ...d, services: { ...d.services, titleLine2: e.target.value } }))}
                  className={inputClass}
                />
              </div>
            </div>
          </section>

          <div className="space-y-4">
            {doc.services.items.map((svc, idx) => (
              <section
                key={svc.id}
                className="rounded-xl border border-white/[0.08] bg-[#121518] p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div>
                    <span className="text-xs font-semibold text-[#d3a548]">
                      SERVIÇO {svc.number}
                    </span>
                    <h3 className="text-base font-semibold text-[#f1ede5]">{svc.name}</h3>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-[#d8dad6]">
                    <input
                      type="checkbox"
                      checked={svc.visible}
                      onChange={(e) =>
                        updateDoc((d) => ({
                          ...d,
                          services: {
                            ...d.services,
                            items: d.services.items.map((it, i) =>
                              i === idx ? { ...it, visible: e.target.checked } : it
                            ),
                          },
                        }))
                      }
                      className="accent-[#d3a548]"
                    />
                    Visível na página inicial
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] text-[#8a9092] mb-1">Nome do serviço</label>
                    <input
                      type="text"
                      value={svc.name}
                      onChange={(e) =>
                        updateDoc((d) => ({
                          ...d,
                          services: {
                            ...d.services,
                            items: d.services.items.map((it, i) =>
                              i === idx ? { ...it, name: e.target.value } : it
                            ),
                          },
                        }))
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#8a9092] mb-1">Frase curta</label>
                    <input
                      type="text"
                      value={svc.short}
                      onChange={(e) =>
                        updateDoc((d) => ({
                          ...d,
                          services: {
                            ...d.services,
                            items: d.services.items.map((it, i) =>
                              i === idx ? { ...it, short: e.target.value } : it
                            ),
                          },
                        }))
                      }
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-[#8a9092] mb-1">Descrição completa</label>
                  <textarea
                    rows={3}
                    value={svc.description}
                    onChange={(e) =>
                      updateDoc((d) => ({
                        ...d,
                        services: {
                          ...d.services,
                          items: d.services.items.map((it, i) =>
                            i === idx ? { ...it, description: e.target.value } : it
                          ),
                        },
                      }))
                    }
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-[#8a9092] mb-1">
                    Pontos incluídos (1 por linha)
                  </label>
                  <textarea
                    rows={4}
                    value={svc.bullets.join("\n")}
                    onChange={(e) =>
                      updateDoc((d) => ({
                        ...d,
                        services: {
                          ...d.services,
                          items: d.services.items.map((it, i) =>
                            i === idx
                              ? {
                                  ...it,
                                  bullets: e.target.value
                                    .split(/\r?\n/)
                                    .map((line) => line.trim())
                                    .filter(Boolean),
                                }
                              : it
                          ),
                        },
                      }))
                    }
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-[#8a9092] mb-1">Descrição SEO (Google)</label>
                  <input
                    type="text"
                    value={svc.seoDescription}
                    onChange={(e) =>
                      updateDoc((d) => ({
                        ...d,
                        services: {
                          ...d.services,
                          items: d.services.items.map((it, i) =>
                            i === idx ? { ...it, seoDescription: e.target.value } : it
                          ),
                        },
                      }))
                    }
                    className={inputClass}
                  />
                </div>

                <WebsiteImageField
                  compact
                  label={`Imagem de capa — ${svc.name}`}
                  src={svc.image.src}
                  alt={svc.image.alt}
                  width={svc.image.width}
                  height={svc.image.height}
                  assets={assets}
                  siteBaseUrl={siteBaseUrl}
                  onAssetUploaded={handleAssetUploaded}
                  onChange={(next) =>
                    updateDoc((d) => ({
                      ...d,
                      services: {
                        ...d.services,
                        items: d.services.items.map((it, i) =>
                          i === idx ? { ...it, image: next } : it
                        ),
                      },
                    }))
                  }
                />
              </section>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: PROJETOS */}
      {activeTab === "projects" && (
        <ProjectsManagerTab
          section={doc.projectsSection}
          projects={doc.projects}
          assets={assets}
          siteBaseUrl={siteBaseUrl}
          onAssetUploaded={handleAssetUploaded}
          onSectionChange={(projectsSection) => updateDoc((d) => ({ ...d, projectsSection }))}
          onProjectsChange={(projects) => updateDoc((d) => ({ ...d, projects }))}
        />
      )}

      {/* TAB 4: SOBRE & ESPAÇO */}
      {activeTab === "atelier" && (
        <div className="space-y-6">
          <section className="rounded-xl border border-white/[0.08] bg-[#121518] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#f1ede5]">Secção &ldquo;Sobre Nós&rdquo; &amp; Boxes de Instalação</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Eyebrow</label>
                <input
                  type="text"
                  value={doc.atelier.eyebrow}
                  onChange={(e) => updateDoc((d) => ({ ...d, atelier: { ...d.atelier, eyebrow: e.target.value } }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Legenda na fotografia principal</label>
                <input
                  type="text"
                  value={doc.atelier.mainImage.label}
                  onChange={(e) =>
                    updateDoc((d) => ({
                      ...d,
                      atelier: {
                        ...d.atelier,
                        mainImage: { ...d.atelier.mainImage, label: e.target.value },
                      },
                    }))
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Parágrafo 1</label>
                <textarea
                  rows={3}
                  value={doc.atelier.paragraph1}
                  onChange={(e) => updateDoc((d) => ({ ...d, atelier: { ...d.atelier, paragraph1: e.target.value } }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Parágrafo 2 (/sobre)</label>
                <textarea
                  rows={3}
                  value={doc.atelier.paragraph2}
                  onChange={(e) => updateDoc((d) => ({ ...d, atelier: { ...d.atelier, paragraph2: e.target.value } }))}
                  className={inputClass}
                />
              </div>
            </div>

            <WebsiteImageField
              compact
              label="Fotografia Principal (Home e /sobre)"
              src={doc.atelier.mainImage.src}
              alt={doc.atelier.mainImage.alt}
              width={doc.atelier.mainImage.width}
              height={doc.atelier.mainImage.height}
              assets={assets}
              siteBaseUrl={siteBaseUrl}
              onAssetUploaded={handleAssetUploaded}
              onChange={(next) =>
                updateDoc((d) => ({
                  ...d,
                  atelier: {
                    ...d.atelier,
                    mainImage: { ...d.atelier.mainImage, ...next },
                  },
                }))
              }
            />
          </section>

          <section className="rounded-xl border border-white/[0.08] bg-[#121518] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#f1ede5]">Galeria &ldquo;Dentro do Espaço&rdquo; (/sobre)</h2>
            <div className="space-y-4">
              {doc.atelier.spacePhotos.map((sp, idx) => (
                <div key={`space-${idx}`} className="rounded-lg border border-white/10 bg-[#0b0d0e] p-3 space-y-2">
                  <div>
                    <label className="block text-[11px] text-[#8a9092] mb-1">Legenda da foto</label>
                    <input
                      type="text"
                      value={sp.label}
                      onChange={(e) =>
                        updateDoc((d) => ({
                          ...d,
                          atelier: {
                            ...d.atelier,
                            spacePhotos: d.atelier.spacePhotos.map((item, i) =>
                              i === idx ? { ...item, label: e.target.value } : item
                            ),
                          },
                        }))
                      }
                      className={inputClass}
                    />
                  </div>
                  <WebsiteImageField
                    compact
                    label={`Fotografia do Espaço ${idx + 1}`}
                    src={sp.src}
                    alt={sp.alt}
                    width={sp.width}
                    height={sp.height}
                    assets={assets}
                    siteBaseUrl={siteBaseUrl}
                    onAssetUploaded={handleAssetUploaded}
                    onChange={(next) =>
                      updateDoc((d) => ({
                        ...d,
                        atelier: {
                          ...d.atelier,
                          spacePhotos: d.atelier.spacePhotos.map((item, i) =>
                            i === idx ? { ...item, ...next } : item
                          ),
                        },
                      }))
                    }
                  />
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-white/[0.08] bg-[#121518] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#f1ede5]">Pilares de Trabalho (/sobre)</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {doc.atelier.pillars.map((pillar, idx) => (
                <div key={pillar.index} className="rounded-lg border border-white/10 bg-[#0b0d0e] p-3 space-y-2">
                  <span className="text-[11px] font-semibold text-[#d3a548]">Pilar {pillar.index}</span>
                  <input
                    type="text"
                    value={pillar.title}
                    onChange={(e) =>
                      updateDoc((d) => ({
                        ...d,
                        atelier: {
                          ...d.atelier,
                          pillars: d.atelier.pillars.map((pl, i) =>
                            i === idx ? { ...pl, title: e.target.value } : pl
                          ),
                        },
                      }))
                    }
                    className={inputClass}
                  />
                  <textarea
                    rows={3}
                    value={pillar.description}
                    onChange={(e) =>
                      updateDoc((d) => ({
                        ...d,
                        atelier: {
                          ...d.atelier,
                          pillars: d.atelier.pillars.map((pl, i) =>
                            i === idx ? { ...pl, description: e.target.value } : pl
                          ),
                        },
                      }))
                    }
                    className={inputClass}
                  />
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 5: PROCESSO & FAQ */}
      {activeTab === "process_faq" && (
        <div className="space-y-6">
          <section className="rounded-xl border border-white/[0.08] bg-[#121518] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#f1ede5]">Etapas do Processo (Como Trabalhamos)</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {doc.process.steps.map((step, idx) => (
                <div key={step.index} className="rounded-lg border border-white/10 bg-[#0b0d0e] p-3 space-y-2">
                  <span className="text-[11px] font-semibold text-[#d3a548]">Etapa {step.index}</span>
                  <input
                    type="text"
                    value={step.title}
                    onChange={(e) =>
                      updateDoc((d) => ({
                        ...d,
                        process: {
                          ...d.process,
                          steps: d.process.steps.map((st, i) =>
                            i === idx ? { ...st, title: e.target.value } : st
                          ),
                        },
                      }))
                    }
                    className={inputClass}
                  />
                  <textarea
                    rows={2}
                    value={step.description}
                    onChange={(e) =>
                      updateDoc((d) => ({
                        ...d,
                        process: {
                          ...d.process,
                          steps: d.process.steps.map((st, i) =>
                            i === idx ? { ...st, description: e.target.value } : st
                          ),
                        },
                      }))
                    }
                    className={inputClass}
                  />
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-white/[0.08] bg-[#121518] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#f1ede5]">Perguntas Frequentes (FAQ)</h2>
                <p className="text-xs text-[#8a9092]">
                  Edita perguntas, respostas e quantas aparecem na página inicial.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <label className="text-xs text-[#d8dad6] inline-flex items-center gap-2">
                  Limite na Home:
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={doc.faq.homeLimit}
                    onChange={(e) =>
                      updateDoc((d) => ({
                        ...d,
                        faq: { ...d.faq, homeLimit: Math.max(1, Math.min(12, Number(e.target.value) || 4)) },
                      }))
                    }
                    className="w-16 rounded border border-white/10 bg-[#090b0c] px-2 py-1 text-xs text-[#f1ede5]"
                  />
                </label>
                <button
                  type="button"
                  onClick={() =>
                    updateDoc((d) => ({
                      ...d,
                      faq: {
                        ...d.faq,
                        items: [
                          ...d.faq.items,
                          {
                            id: `faq-${Date.now().toString(36)}`,
                            question: "Nova pergunta frequente?",
                            answer: "Resposta clara em português de Portugal.",
                            visible: true,
                          },
                        ],
                      },
                    }))
                  }
                  className="inline-flex items-center gap-1 rounded bg-[#d3a548] px-3 py-1.5 text-xs font-semibold text-[#0b0d0e]"
                >
                  <Plus className="h-3.5 w-3.5" /> Adicionar Pergunta
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {doc.faq.items.map((item, idx) => (
                <div key={item.id} className="rounded-lg border border-white/10 bg-[#0b0d0e] p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#d3a548]">Pergunta #{idx + 1}</span>
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 text-xs text-[#d8dad6]">
                        <input
                          type="checkbox"
                          checked={item.visible}
                          onChange={(e) =>
                            updateDoc((d) => ({
                              ...d,
                              faq: {
                                ...d.faq,
                                items: d.faq.items.map((q, i) =>
                                  i === idx ? { ...q, visible: e.target.checked } : q
                                ),
                              },
                            }))
                          }
                          className="accent-[#d3a548]"
                        />
                        Visível
                      </label>
                      <button
                        type="button"
                        disabled={doc.faq.items.length <= 1}
                        onClick={() =>
                          updateDoc((d) => ({
                            ...d,
                            faq: {
                              ...d.faq,
                              items: d.faq.items.filter((_, i) => i !== idx),
                            },
                          }))
                        }
                        className="rounded border border-red-500/30 p-1 text-red-400 disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={item.question}
                    onChange={(e) =>
                      updateDoc((d) => ({
                        ...d,
                        faq: {
                          ...d.faq,
                          items: d.faq.items.map((q, i) =>
                            i === idx ? { ...q, question: e.target.value } : q
                          ),
                        },
                      }))
                    }
                    className={inputClass}
                  />
                  <textarea
                    rows={3}
                    value={item.answer}
                    onChange={(e) =>
                      updateDoc((d) => ({
                        ...d,
                        faq: {
                          ...d.faq,
                          items: d.faq.items.map((q, i) =>
                            i === idx ? { ...q, answer: e.target.value } : q
                          ),
                        },
                      }))
                    }
                    className={inputClass}
                  />
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 6: CONTACTOS & GERAL */}
      {activeTab === "contact" && (
        <div className="space-y-6">
          <section className="rounded-xl border border-white/[0.08] bg-[#121518] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#f1ede5]">SEO Global e Identidade</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Nome da marca</label>
                <input
                  type="text"
                  value={doc.general.siteName}
                  onChange={(e) => updateDoc((d) => ({ ...d, general: { ...d.general, siteName: e.target.value } }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Título SEO principal</label>
                <input
                  type="text"
                  value={doc.general.seoTitle}
                  onChange={(e) => updateDoc((d) => ({ ...d, general: { ...d.general, seoTitle: e.target.value } }))}
                  className={inputClass}
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-[#8a9092] mb-1">Descrição SEO principal</label>
              <textarea
                rows={2}
                value={doc.general.seoDescription}
                onChange={(e) => updateDoc((d) => ({ ...d, general: { ...d.general, seoDescription: e.target.value } }))}
                className={inputClass}
              />
            </div>
          </section>

          <section className="rounded-xl border border-white/[0.08] bg-[#121518] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#f1ede5]">Contactos, Morada e Redes Sociais</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Telefone</label>
                <input
                  type="text"
                  value={doc.contact.phone}
                  onChange={(e) => updateDoc((d) => ({ ...d, contact: { ...d.contact, phone: e.target.value } }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">E-mail de contacto</label>
                <input
                  type="email"
                  value={doc.contact.email}
                  onChange={(e) => updateDoc((d) => ({ ...d, contact: { ...d.contact, email: e.target.value } }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Link WhatsApp</label>
                <input
                  type="text"
                  value={doc.contact.whatsappUrl}
                  onChange={(e) => updateDoc((d) => ({ ...d, contact: { ...d.contact, whatsappUrl: e.target.value } }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Link Instagram</label>
                <input
                  type="text"
                  value={doc.contact.instagramUrl}
                  onChange={(e) => updateDoc((d) => ({ ...d, contact: { ...d.contact, instagramUrl: e.target.value } }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Link Facebook</label>
                <input
                  type="text"
                  value={doc.contact.facebookUrl}
                  onChange={(e) => updateDoc((d) => ({ ...d, contact: { ...d.contact, facebookUrl: e.target.value } }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Link Google Maps</label>
                <input
                  type="text"
                  value={doc.contact.mapsUrl}
                  onChange={(e) => updateDoc((d) => ({ ...d, contact: { ...d.contact, mapsUrl: e.target.value } }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Rua / Pavilhão</label>
                <input
                  type="text"
                  value={doc.contact.street}
                  onChange={(e) => updateDoc((d) => ({ ...d, contact: { ...d.contact, street: e.target.value } }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Código Postal &amp; Cidade</label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={doc.contact.postalCode}
                    onChange={(e) => updateDoc((d) => ({ ...d, contact: { ...d.contact, postalCode: e.target.value } }))}
                    className={inputClass}
                  />
                  <input
                    type="text"
                    value={doc.contact.city}
                    onChange={(e) => updateDoc((d) => ({ ...d, contact: { ...d.contact, city: e.target.value } }))}
                    className={inputClass}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-white/10">
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Horários (1 por linha: Dias | Horário)</label>
                <textarea
                  rows={3}
                  value={doc.contact.hours.map((h) => `${h.days} | ${h.time}`).join("\n")}
                  onChange={(e) => {
                    const nextHours = e.target.value
                      .split(/\r?\n/)
                      .map((line) => {
                        const [days, ...rest] = line.split("|");
                        const time = rest.join("|").trim();
                        return days?.trim() && time ? { days: days.trim(), time } : null;
                      })
                      .filter((x): x is { days: string; time: string } => x !== null);
                    if (nextHours.length > 0) {
                      updateDoc((d) => ({ ...d, contact: { ...d.contact, hours: nextHours } }));
                    }
                  }}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#8a9092] mb-1">Frase do rodapé</label>
                <input
                  type="text"
                  value={doc.footer.tagline}
                  onChange={(e) => updateDoc((d) => ({ ...d, footer: { ...d.footer, tagline: e.target.value } }))}
                  className={inputClass}
                />
                <label className="block text-[11px] text-[#8a9092] mt-2 mb-1">Localização no copyright</label>
                <input
                  type="text"
                  value={doc.footer.copyrightLocation}
                  onChange={(e) => updateDoc((d) => ({ ...d, footer: { ...d.footer, copyrightLocation: e.target.value } }))}
                  className={inputClass}
                />
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 7: BIBLIOTECA DE IMAGENS */}
      {activeTab === "media" && (
        <section className="rounded-xl border border-white/[0.08] bg-[#121518] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#f1ede5]">
                Biblioteca de Imagens do Site ({assets.length})
              </h2>
              <p className="text-xs text-[#8a9092]">
                Carrega novas fotografias limpas (sem marca de água) para usar nos projetos, serviços ou hero.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#d3a548] px-4 py-2 text-xs font-semibold text-[#0b0d0e] hover:bg-[#e1b960]">
              {isUploadingMedia ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ImagePlus className="h-4 w-4" />
              )}
              {isUploadingMedia ? "A carregar…" : "Carregar fotografias"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/*"
                multiple
                disabled={isUploadingMedia}
                onChange={handleBulkMediaUpload}
                className="hidden"
              />
            </label>
          </div>

          {assets.length === 0 ? (
            <div className="rounded-lg border border-dashed border-white/15 bg-[#090b0c] p-10 text-center text-xs text-[#8a9092]">
              Ainda não existem fotografias carregadas manualmente no X-Flow. Usa o botão acima para adicionar novas fotos ou carrega diretamente dentro de qualquer projeto/serviço.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {assets.map((asset) => (
                <div
                  key={asset.id}
                  className="overflow-hidden rounded-lg border border-white/10 bg-[#090b0c] flex flex-col"
                >
                  <div className="aspect-[4/3] bg-black/50 overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={asset.url}
                      alt={asset.altText || asset.filename}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <p className="truncate text-xs font-medium text-[#f1ede5]">{asset.filename}</p>
                      <p className="text-[10px] text-[#8a9092]">
                        {asset.width ?? "?"}×{asset.height ?? "?"} px · {Math.round(asset.byteSize / 1024)} KB
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <input
                        type="text"
                        readOnly
                        value={asset.url}
                        onClick={(e) => (e.target as HTMLInputElement).select()}
                        className="w-full rounded border border-white/10 bg-black/40 px-1.5 py-1 text-[10px] text-[#a9adae]"
                      />
                      <button
                        type="button"
                        onClick={() => handleDeleteAsset(asset.id)}
                        title="Eliminar imagem"
                        className="rounded p-1 text-red-400 hover:bg-red-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
