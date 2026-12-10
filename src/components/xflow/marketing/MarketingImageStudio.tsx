"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  Download,
  Eye,
  Loader2,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  Sparkles,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  createSocialPostAction,
  updateSocialPostAction,
} from "@/app/actions/marketing";
import { MAX_CAROUSEL_SLIDES } from "@/domains/marketing/rules";
import {
  createLicensePlateLayer,
  createLogoLayer,
  createPhotoLayer,
  createStudioDocumentFromMedia,
  createTextLayer,
  duplicateStudioLayer,
  reorderStudioLayer,
  resizeStudioDocumentPreset,
  snapLayerPosition,
  STUDIO_CANVAS_PRESETS,
  STUDIO_TEMPLATES,
  uidStudio,
  type StudioAspectPreset,
  type StudioDocument,
  type StudioGuideLine,
  type StudioLayer,
  type StudioTemplateMeta,
} from "@/domains/marketing/studio";
import {
  ALL_EXISTING_CONTENT_RECIPES,
  findSavedSlideForRecipe,
  resolveExistingContentStudioDoc,
  type ExistingContentRecipeMeta,
} from "@/domains/marketing/studio-presets";
import type { SocialFormat, SocialMediaItem, SocialPostRecord } from "@/domains/marketing/types";
import { cn } from "@/lib/utils";
import { exportStudioDocumentDataUrl, renderStudioDocumentToCanvas } from "./studio-canvas";
import { StudioInspectorPanel } from "./StudioInspectorPanel";
import { StudioLibrarySidebar, type StudioLibraryAsset } from "./StudioLibrarySidebar";

export interface StudioLaunchTarget {
  postId: string;
  slideIndex?: number;
  imageSrc?: string;
  studioDoc?: StudioDocument;
  format?: SocialFormat;
  title?: string;
}

interface MarketingImageStudioProps {
  posts: SocialPostRecord[];
  launchTarget?: StudioLaunchTarget | null;
  isActive?: boolean;
  onPostSaved: (post: SocialPostRecord, isNew: boolean, manual?: boolean) => void;
  onBackFromStudio?: () => void;
}

interface StudioTargetState {
  postId: string;
  slideIndex: number;
  saveMode: "append" | "replace";
}

interface StudioDraftEntry {
  doc: StudioDocument;
  target: StudioTargetState;
  dirty: boolean;
  revision: number;
  updatedAt: number;
}

type AutoSaveState = "idle" | "pending" | "saving" | "saved" | "error";

const PENDING_DRAFTS_STORAGE_KEY = "xflow:studio-pending-drafts:v1";

function resolveDraftKey(doc: StudioDocument, target: StudioTargetState): string {
  if (doc.sourceRecipeId) return `recipe:${doc.sourceRecipeId}`;
  if (target.postId !== "__new__" && target.saveMode === "replace") {
    return `slide:${target.postId}:${target.slideIndex}`;
  }
  return `doc:${doc.id}`;
}

function readPendingDraftsMap(): Record<string, StudioDraftEntry> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(PENDING_DRAFTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, StudioDraftEntry>) : {};
  } catch {
    return {};
  }
}

function writePendingDraftEntry(key: string, entry: StudioDraftEntry): void {
  if (typeof window === "undefined") return;
  try {
    const current = readPendingDraftsMap();
    current[key] = entry;
    const entries = Object.entries(current).sort(
      (a, b) => (b[1].updatedAt ?? 0) - (a[1].updatedAt ?? 0)
    );
    const trimmed = Object.fromEntries(entries.slice(0, 12));
    window.localStorage.setItem(PENDING_DRAFTS_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota or serialization errors gracefully
  }
}

function removePendingDraftEntry(key: string): void {
  if (typeof window === "undefined") return;
  try {
    const current = readPendingDraftsMap();
    if (!(key in current)) return;
    delete current[key];
    window.localStorage.setItem(PENDING_DRAFTS_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage errors
  }
}

function formatTimeNowPt(): string {
  try {
    return new Date().toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

type DragInteraction =
  | {
      kind: "move";
      layerId: string;
      startCanvasX: number;
      startCanvasY: number;
      origX: number;
      origY: number;
      width: number;
      height: number;
    }
  | {
      kind: "resize";
      handle: "nw" | "ne" | "sw" | "se" | "e";
      layerId: string;
      startCanvasX: number;
      startCanvasY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
      origFontSize?: number;
    }
  | {
      kind: "rotate";
      layerId: string;
      centerX: number;
      centerY: number;
      startAngle: number;
      origRotation: number;
    };

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Não foi possível ler a imagem."));
    reader.readAsDataURL(file);
  });
}

async function readCompressedImageDataUrl(file: File): Promise<string> {
  const rawUrl = await readFileAsDataUrl(file);
  if (typeof document === "undefined" || !file.type.startsWith("image/")) {
    return rawUrl;
  }
  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxSide = 1600;
        const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const targetW = Math.max(1, Math.round((img.naturalWidth || maxSide) * scale));
        const targetH = Math.max(1, Math.round((img.naturalHeight || maxSide) * scale));
        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const webp = canvas.toDataURL("image/webp", 0.9);
        if (webp.startsWith("data:image/webp")) {
          resolve(webp.length < rawUrl.length ? webp : rawUrl);
          return;
        }
        const jpeg = canvas.toDataURL("image/jpeg", 0.9);
        resolve(jpeg.length < rawUrl.length ? jpeg : rawUrl);
      } catch {
        resolve(rawUrl);
      }
    };
    img.onerror = () => resolve(rawUrl);
    img.src = rawUrl;
  });
}

function buildBaseDocumentFromTarget(target?: StudioLaunchTarget | null): StudioDocument {
  if (target?.studioDoc) {
    return structuredClone(target.studioDoc);
  }
  if (target?.imageSrc) {
    const recipeDoc = resolveExistingContentStudioDoc(target.imageSrc);
    if (recipeDoc) return recipeDoc;
    return createStudioDocumentFromMedia({
      src: target.imageSrc,
      format: target.format,
      title: target.title,
    });
  }
  const tpl =
    target?.format === "story" ? STUDIO_TEMPLATES[0] : STUDIO_TEMPLATES[2];
  return tpl.build({
    title: target?.title || undefined,
  });
}

function resolveInitialStudioState(target?: StudioLaunchTarget | null): {
  doc: StudioDocument;
  target: StudioTargetState;
  restoredPending: boolean;
} {
  const baseDoc = buildBaseDocumentFromTarget(target);
  const initialTarget: StudioTargetState = target?.postId
    ? {
        postId: target.postId,
        slideIndex: target.slideIndex ?? 0,
        saveMode: typeof target.slideIndex === "number" ? "replace" : "append",
      }
    : {
        postId: "__new__",
        slideIndex: 0,
        saveMode: "replace",
      };

  const pending = readPendingDraftsMap();
  const byRecipe = baseDoc.sourceRecipeId ? pending[`recipe:${baseDoc.sourceRecipeId}`] : undefined;
  const bySlide =
    initialTarget.postId !== "__new__" && initialTarget.saveMode === "replace"
      ? pending[`slide:${initialTarget.postId}:${initialTarget.slideIndex}`]
      : undefined;
  const candidate = bySlide ?? byRecipe;

  if (candidate?.doc && candidate.dirty) {
    return {
      doc: structuredClone(candidate.doc),
      target: candidate.target ?? initialTarget,
      restoredPending: true,
    };
  }

  return {
    doc: baseDoc,
    target: initialTarget,
    restoredPending: false,
  };
}

function pointInsideLayer(layer: StudioLayer, px: number, py: number): boolean {
  const cx = layer.x + layer.width / 2;
  const cy = layer.y + layer.height / 2;
  const dx = px - cx;
  const dy = py - cy;
  const rad = (-layer.rotation * Math.PI) / 180;
  const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
  const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
  const pad = Math.max(8, layer.height < 20 ? 12 : 0);
  return (
    Math.abs(lx) <= layer.width / 2 + pad &&
    Math.abs(ly) <= layer.height / 2 + pad
  );
}

export function MarketingImageStudio({
  posts,
  launchTarget,
  isActive = true,
  onPostSaved,
  onBackFromStudio,
}: MarketingImageStudioProps) {
  const [initialResolved] = useState(() => resolveInitialStudioState(launchTarget));
  const [doc, setDoc] = useState<StudioDocument>(() => initialResolved.doc);
  const [past, setPast] = useState<StudioDocument[]>([]);
  const [future, setFuture] = useState<StudioDocument[]>([]);

  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(() => {
    const textLayer = initialResolved.doc.layers.find((l) => l.type === "text" && l.name.includes("Título"));
    return textLayer?.id ?? initialResolved.doc.layers[initialResolved.doc.layers.length - 1]?.id ?? null;
  });
  const [leftTab, setLeftTab] = useState<"templates" | "elements" | "photos" | "layers">(
    () => (launchTarget ? "elements" : "templates")
  );
  const [inspectorTab, setInspectorTab] = useState<"layer" | "background">("layer");
  const [showSafeZones, setShowSafeZones] = useState<boolean>(
    () => (launchTarget?.format ?? "story") === "story"
  );
  const [zoomPct, setZoomPct] = useState<number>(() =>
    initialResolved.doc.preset === "story" ? 36 : 44
  );
  const [guides, setGuides] = useState<StudioGuideLine[]>([]);

  const [targetPostId, setTargetPostId] = useState<string>(() => initialResolved.target.postId);
  const [saveMode, setSaveMode] = useState<"append" | "replace">(() => initialResolved.target.saveMode);
  const [targetSlideIdx, setTargetSlideIdx] = useState<number>(() => initialResolved.target.slideIndex);

  const [editRevision, setEditRevision] = useState<number>(() =>
    initialResolved.restoredPending ? 1 : 0
  );
  const [autoSaveState, setAutoSaveState] = useState<AutoSaveState>(() =>
    initialResolved.restoredPending ? "pending" : "idle"
  );
  const [lastSavedAtLabel, setLastSavedAtLabel] = useState<string>("");

  const [isExporting, setIsExporting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const textInputRef = useRef<HTMLTextAreaElement | null>(null);
  const dragRef = useRef<DragInteraction | null>(null);
  const dragSnapshotRef = useRef<StudioDocument | null>(null);

  const docRef = useRef<StudioDocument>(initialResolved.doc);
  const postsRef = useRef<SocialPostRecord[]>(posts);
  const targetRef = useRef<StudioTargetState>(initialResolved.target);
  const editRevisionRef = useRef<number>(initialResolved.restoredPending ? 1 : 0);
  const savedRevisionRef = useRef<number>(0);
  const sessionDraftsRef = useRef<Map<string, StudioDraftEntry>>(new Map());
  const inFlightSaveRef = useRef<boolean>(false);
  const queuedSaveRef = useRef<boolean>(false);
  const prevActiveRef = useRef<boolean>(isActive);

  useEffect(() => {
    postsRef.current = posts;
  }, [posts]);

  const updateTarget = useCallback((next: StudioTargetState) => {
    targetRef.current = next;
    setTargetPostId(next.postId);
    setTargetSlideIdx(next.slideIndex);
    setSaveMode(next.saveMode);
  }, []);

  const persistSnapshot = useCallback(
    async (
      snapshotDoc: StudioDocument,
      snapshotRev: number,
      snapshotTarget: StudioTargetState,
      manual = false
    ) => {
      if (inFlightSaveRef.current) {
        queuedSaveRef.current = true;
        return;
      }

      const executeOne = async (
        runDoc: StudioDocument,
        runRev: number,
        runTarget: StudioTargetState,
        runManual: boolean
      ) => {
        const draftKey = resolveDraftKey(runDoc, runTarget);
        const exported = await exportStudioDocumentDataUrl(runDoc, "post-storage");
        const docClone = structuredClone(runDoc);
        const mediaItem: SocialMediaItem = {
          id: uidStudio("slide"),
          dataUrl: exported.dataUrl,
          mimeType: exported.mimeType,
          alt: `${runDoc.name} (${runDoc.width}×${runDoc.height})`.slice(0, 180),
          studioDoc: docClone,
        };

        const currentTargetPost =
          runTarget.postId !== "__new__"
            ? postsRef.current.find((p) => p.id === runTarget.postId) ?? null
            : null;

        if (!currentTargetPost) {
          const format: SocialFormat = runDoc.preset === "story" ? "story" : "static";
          const rawTitle = runDoc.name.trim().slice(0, 180);
          const safeTitle = rawTitle.length >= 2 ? rawTitle : "Nova arte X-Motion";
          const res = await createSocialPostAction({
            title: safeTitle,
            format,
            pillar: "process",
            status: "ready",
            scheduledFor: null,
            scheduledTime: "19:00",
            isPinned: false,
            hook: "",
            caption: "",
            scriptNotes: "",
            cta: "",
            ownerConsent: true,
            mediaItems: [mediaItem],
          });
          if (!res.ok) {
            setAutoSaveState("error");
            setStatusMsg({ type: "err", text: res.error });
            return;
          }

          const newTarget: StudioTargetState = {
            postId: res.post.id,
            slideIndex: 0,
            saveMode: "replace",
          };
          postsRef.current = [res.post, ...postsRef.current];
          removePendingDraftEntry(draftKey);
          const syncedKey = resolveDraftKey(docClone, newTarget);
          sessionDraftsRef.current.set(syncedKey, {
            doc: docClone,
            target: newTarget,
            dirty: false,
            revision: runRev,
            updatedAt: Date.now(),
          });

          if (docRef.current.id === runDoc.id) {
            updateTarget(newTarget);
            savedRevisionRef.current = Math.max(savedRevisionRef.current, runRev);
            if (editRevisionRef.current <= runRev) {
              setAutoSaveState("saved");
              setLastSavedAtLabel(formatTimeNowPt());
            }
          }

          onPostSaved(res.post, true, runManual);
          if (runManual) {
            setStatusMsg({
              type: "ok",
              text: `Nova peça "${res.post.title}" criada com a imagem em ${runDoc.width}×${runDoc.height}px.`,
            });
          }
          return;
        }

        const currentMedia = [...currentTargetPost.mediaItems];
        let savedIdx = runTarget.slideIndex;
        if (
          runTarget.saveMode === "replace" &&
          currentMedia.length > 0 &&
          runTarget.slideIndex < currentMedia.length
        ) {
          currentMedia[runTarget.slideIndex] = {
            ...currentMedia[runTarget.slideIndex],
            dataUrl: mediaItem.dataUrl,
            mimeType: mediaItem.mimeType,
            alt: currentMedia[runTarget.slideIndex].alt || mediaItem.alt,
            studioDoc: docClone,
          };
        } else {
          if (currentMedia.length >= MAX_CAROUSEL_SLIDES) {
            setAutoSaveState("error");
            setStatusMsg({
              type: "err",
              text: `Esta publicação já tem o máximo de ${MAX_CAROUSEL_SLIDES} slides.`,
            });
            return;
          }
          currentMedia.push(mediaItem);
          savedIdx = currentMedia.length - 1;
        }

        const res = await updateSocialPostAction(currentTargetPost.id, {
          vehicleId: currentTargetPost.vehicleId,
          title: currentTargetPost.title,
          format: currentTargetPost.format,
          pillar: currentTargetPost.pillar,
          status: currentTargetPost.status,
          scheduledFor: currentTargetPost.scheduledFor,
          scheduledTime: currentTargetPost.scheduledTime,
          isPinned: currentTargetPost.isPinned,
          hook: currentTargetPost.hook,
          caption: currentTargetPost.caption,
          scriptNotes: currentTargetPost.scriptNotes,
          cta: currentTargetPost.cta,
          ownerConsent: currentTargetPost.ownerConsent,
          publishedPermalink: currentTargetPost.publishedPermalink,
          mediaItems: currentMedia,
        });

        if (!res.ok) {
          setAutoSaveState("error");
          setStatusMsg({ type: "err", text: res.error });
          return;
        }

        const updatedTarget: StudioTargetState = {
          postId: res.post.id,
          slideIndex: savedIdx,
          saveMode: "replace",
        };
        postsRef.current = postsRef.current.map((p) => (p.id === res.post.id ? res.post : p));
        removePendingDraftEntry(draftKey);
        const syncedKey = resolveDraftKey(docClone, updatedTarget);
        sessionDraftsRef.current.set(syncedKey, {
          doc: docClone,
          target: updatedTarget,
          dirty: false,
          revision: runRev,
          updatedAt: Date.now(),
        });

        if (docRef.current.id === runDoc.id) {
          updateTarget(updatedTarget);
          savedRevisionRef.current = Math.max(savedRevisionRef.current, runRev);
          if (editRevisionRef.current <= runRev) {
            setAutoSaveState("saved");
            setLastSavedAtLabel(formatTimeNowPt());
          }
        }

        onPostSaved(res.post, false, runManual);
        if (runManual) {
          setStatusMsg({
            type: "ok",
            text: `Guardado no slide #${savedIdx + 1} de "${res.post.title}".`,
          });
        }
      };

      inFlightSaveRef.current = true;
      setAutoSaveState("saving");
      if (manual) {
        setIsExporting(true);
        setStatusMsg(null);
      }

      try {
        let nextDoc = snapshotDoc;
        let nextRev = snapshotRev;
        let nextTarget = snapshotTarget;
        let nextManual = manual;

        while (true) {
          await executeOne(nextDoc, nextRev, nextTarget, nextManual);
          if (!queuedSaveRef.current || editRevisionRef.current <= savedRevisionRef.current) {
            queuedSaveRef.current = false;
            break;
          }
          queuedSaveRef.current = false;
          nextDoc = docRef.current;
          nextRev = editRevisionRef.current;
          nextTarget = targetRef.current;
          nextManual = false;
        }
      } catch (err) {
        setAutoSaveState("error");
        setStatusMsg({
          type: "err",
          text: err instanceof Error ? err.message : "Erro ao guardar imagem no X-Flow.",
        });
      } finally {
        inFlightSaveRef.current = false;
        if (manual) {
          setIsExporting(false);
        }
      }
    },
    [onPostSaved, updateTarget]
  );

  // Debounced automatic save after any edit
  useEffect(() => {
    if (editRevision === 0 || editRevision <= savedRevisionRef.current) return;
    const timer = window.setTimeout(() => {
      void persistSnapshot(docRef.current, editRevisionRef.current, targetRef.current, false);
    }, 550);
    return () => window.clearTimeout(timer);
  }, [editRevision, persistSnapshot]);

  // Flush pending edits immediately when switching away from Studio tab or pagehide
  useEffect(() => {
    if (prevActiveRef.current && !isActive && editRevisionRef.current > savedRevisionRef.current) {
      void persistSnapshot(docRef.current, editRevisionRef.current, targetRef.current, false);
    }
    prevActiveRef.current = isActive;
  }, [isActive, persistSnapshot]);

  useEffect(() => {
    const onPageHide = () => {
      if (editRevisionRef.current > savedRevisionRef.current) {
        const key = resolveDraftKey(docRef.current, targetRef.current);
        writePendingDraftEntry(key, {
          doc: docRef.current,
          target: targetRef.current,
          dirty: true,
          revision: editRevisionRef.current,
          updatedAt: Date.now(),
        });
      }
    };
    window.addEventListener("pagehide", onPageHide);
    return () => window.removeEventListener("pagehide", onPageHide);
  }, []);

  const markDirtyChange = useCallback((nextDoc: StudioDocument) => {
    const nextRev = editRevisionRef.current + 1;
    editRevisionRef.current = nextRev;
    setEditRevision(nextRev);
    setAutoSaveState("pending");
    const key = resolveDraftKey(nextDoc, targetRef.current);
    const entry: StudioDraftEntry = {
      doc: structuredClone(nextDoc),
      target: targetRef.current,
      dirty: true,
      revision: nextRev,
      updatedAt: Date.now(),
    };
    sessionDraftsRef.current.set(key, entry);
    writePendingDraftEntry(key, entry);
  }, []);

  const commitDoc = useCallback(
    (updater: (prev: StudioDocument) => StudioDocument) => {
      const prev = docRef.current;
      const next = updater(prev);
      if (next === prev) return;
      docRef.current = next;
      setPast((p) => [...p.slice(-34), prev]);
      setFuture([]);
      setDoc(next);
      markDirtyChange(next);
    },
    [markDirtyChange]
  );

  const handleUndo = useCallback(() => {
    setPast((p) => {
      if (p.length === 0) return p;
      const previous = p[p.length - 1];
      const current = docRef.current;
      docRef.current = previous;
      setFuture((f) => [current, ...f.slice(0, 34)]);
      setDoc(previous);
      markDirtyChange(previous);
      return p.slice(0, -1);
    });
  }, [markDirtyChange]);

  const handleRedo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const [next, ...rest] = f;
      const current = docRef.current;
      docRef.current = next;
      setPast((p) => [...p.slice(-34), current]);
      setDoc(next);
      markDirtyChange(next);
      return rest;
    });
  }, [markDirtyChange]);

  // Render live canvas whenever doc updates
  useEffect(() => {
    let active = true;
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderStudioDocumentToCanvas(doc, canvas).catch(() => {
      if (active) {
        setStatusMsg({ type: "err", text: "Erro ao renderizar pré-visualização." });
      }
    });
    return () => {
      active = false;
    };
  }, [doc]);

  const selectedLayer = useMemo(
    () => doc.layers.find((l) => l.id === selectedLayerId) ?? null,
    [doc.layers, selectedLayerId]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        if (inInput) return;
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        if (inInput) return;
        e.preventDefault();
        handleRedo();
        return;
      }
      if (inInput || !selectedLayer) return;

      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        commitDoc((prev) => ({
          ...prev,
          layers: prev.layers.filter((l) => l.id !== selectedLayer.id),
        }));
        setSelectedLayerId(null);
      } else if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
        if (selectedLayer.locked) return;
        e.preventDefault();
        const step = e.shiftKey ? 10 : 2;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        commitDoc((prev) => ({
          ...prev,
          layers: prev.layers.map((l) =>
            l.id === selectedLayer.id ? { ...l, x: l.x + dx, y: l.y + dy } : l
          ),
        }));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [commitDoc, handleRedo, handleUndo, selectedLayer]);

  const libraryAssets = useMemo<StudioLibraryAsset[]>(() => {
    const seen = new Set<string>();
    const out: StudioLibraryAsset[] = [];
    for (const post of posts) {
      for (const item of post.mediaItems) {
        if (!item.dataUrl || seen.has(item.dataUrl)) continue;
        seen.add(item.dataUrl);
        out.push({
          id: `${post.id}-${item.id}`,
          label: item.alt || post.title,
          src: item.dataUrl,
        });
      }
    }
    return out;
  }, [posts]);

  const savedRecipeIds = useMemo(() => {
    const ids = new Set<string>();
    for (const post of posts) {
      for (const item of post.mediaItems) {
        if (item.studioDoc?.sourceRecipeId) {
          ids.add(item.studioDoc.sourceRecipeId);
        }
      }
    }
    return ids;
  }, [posts]);

  const activeSourceRecipe = useMemo(
    () =>
      doc.sourceRecipeId
        ? ALL_EXISTING_CONTENT_RECIPES.find((r) => r.id === doc.sourceRecipeId) ?? null
        : null,
    [doc.sourceRecipeId]
  );

  const clientToCanvas = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: ((clientX - rect.left) / rect.width) * doc.width,
      y: ((clientY - rect.top) / rect.height) * doc.height,
    };
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const pt = clientToCanvas(e.clientX, e.clientY);
    for (let i = doc.layers.length - 1; i >= 0; i -= 1) {
      const layer = doc.layers[i];
      if (!layer.visible) continue;
      if (pointInsideLayer(layer, pt.x, pt.y)) {
        setSelectedLayerId(layer.id);
        setInspectorTab("layer");
        if (!layer.locked) {
          dragSnapshotRef.current = doc;
          dragRef.current = {
            kind: "move",
            layerId: layer.id,
            startCanvasX: pt.x,
            startCanvasY: pt.y,
            origX: layer.x,
            origY: layer.y,
            width: layer.width,
            height: layer.height,
          };
          e.currentTarget.setPointerCapture(e.pointerId);
        }
        return;
      }
    }
    setSelectedLayerId(null);
    setInspectorTab("background");
  };

  const handleHandlePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    handle: "nw" | "ne" | "sw" | "se" | "e" | "rotate",
    layer: StudioLayer
  ) => {
    e.stopPropagation();
    if (layer.locked) return;
    const pt = clientToCanvas(e.clientX, e.clientY);
    dragSnapshotRef.current = doc;
    if (handle === "rotate") {
      const cx = layer.x + layer.width / 2;
      const cy = layer.y + layer.height / 2;
      dragRef.current = {
        kind: "rotate",
        layerId: layer.id,
        centerX: cx,
        centerY: cy,
        startAngle: Math.atan2(pt.y - cy, pt.x - cx),
        origRotation: layer.rotation,
      };
    } else {
      dragRef.current = {
        kind: "resize",
        handle,
        layerId: layer.id,
        startCanvasX: pt.x,
        startCanvasY: pt.y,
        origX: layer.x,
        origY: layer.y,
        origW: layer.width,
        origH: layer.height,
        origFontSize: layer.type === "text" ? layer.fontSize : undefined,
      };
    }
    stageRef.current?.setPointerCapture(e.pointerId);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const pt = clientToCanvas(e.clientX, e.clientY);

    if (drag.kind === "move") {
      const rawX = drag.origX + (pt.x - drag.startCanvasX);
      const rawY = drag.origY + (pt.y - drag.startCanvasY);
      const snapped = snapLayerPosition(
        rawX,
        rawY,
        drag.width,
        drag.height,
        doc.width,
        doc.height
      );
      setGuides(snapped.guides);
      const next = {
        ...docRef.current,
        layers: docRef.current.layers.map((l) =>
          l.id === drag.layerId ? { ...l, x: snapped.x, y: snapped.y } : l
        ),
      };
      docRef.current = next;
      setDoc(next);
      return;
    }

    if (drag.kind === "rotate") {
      const angle = Math.atan2(pt.y - drag.centerY, pt.x - drag.centerX);
      let deg = drag.origRotation + ((angle - drag.startAngle) * 180) / Math.PI;
      if (Math.abs(deg) <= 3) deg = 0;
      if (Math.abs(deg - 90) <= 3) deg = 90;
      if (Math.abs(deg + 90) <= 3) deg = -90;
      const normalized = Math.round(((deg + 180) % 360 + 360) % 360 - 180);
      const next = {
        ...docRef.current,
        layers: docRef.current.layers.map((l) =>
          l.id === drag.layerId ? { ...l, rotation: normalized } : l
        ),
      };
      docRef.current = next;
      setDoc(next);
      return;
    }

    // Resize
    const dx = pt.x - drag.startCanvasX;
    const dy = pt.y - drag.startCanvasY;
    let nextX = drag.origX;
    let nextY = drag.origY;
    let nextW = drag.origW;
    let nextH = drag.origH;

    if (drag.handle === "e") {
      nextW = Math.max(40, drag.origW + dx);
    } else {
      if (drag.handle.includes("e")) nextW = Math.max(32, drag.origW + dx);
      if (drag.handle.includes("s")) nextH = Math.max(12, drag.origH + dy);
      if (drag.handle.includes("w")) {
        nextW = Math.max(32, drag.origW - dx);
        nextX = drag.origX + (drag.origW - nextW);
      }
      if (drag.handle.includes("n")) {
        nextH = Math.max(12, drag.origH - dy);
        nextY = drag.origY + (drag.origH - nextH);
      }
    }

    const nextDragged: StudioDocument = {
      ...docRef.current,
      layers: docRef.current.layers.map((l) => {
        if (l.id !== drag.layerId) return l;
        if (l.type === "text" && drag.origFontSize && drag.handle !== "e") {
          const ratio = Math.max(0.35, nextH / Math.max(20, drag.origH));
          return {
            ...l,
            x: Math.round(nextX),
            y: Math.round(nextY),
            width: Math.round(nextW),
            height: Math.round(nextH),
            fontSize: Math.max(14, Math.min(180, Math.round(drag.origFontSize * ratio))),
          };
        }
        return {
          ...l,
          x: Math.round(nextX),
          y: Math.round(nextY),
          width: Math.round(nextW),
          height: Math.round(nextH),
        };
      }),
    };
    docRef.current = nextDragged;
    setDoc(nextDragged);
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    if (dragSnapshotRef.current) {
      const snap = dragSnapshotRef.current;
      setPast((p) => [...p.slice(-34), snap]);
      setFuture([]);
    }
    dragRef.current = null;
    dragSnapshotRef.current = null;
    setGuides([]);
    markDirtyChange(docRef.current);
    try {
      stageRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture wasn't active on stage
    }
  };

  const updateLayer = (layerId: string, patch: Partial<StudioLayer>) => {
    commitDoc((prev) => ({
      ...prev,
      layers: prev.layers.map((l) => (l.id === layerId ? ({ ...l, ...patch } as StudioLayer) : l)),
    }));
  };

  const addLayerAndSelect = (layer: StudioLayer, atBottom = false) => {
    commitDoc((prev) => ({
      ...prev,
      layers: atBottom ? [layer, ...prev.layers] : [...prev.layers, layer],
    }));
    setSelectedLayerId(layer.id);
    setInspectorTab("layer");
  };

  const replaceBackdropOrAdd = (layer: StudioLayer, asBackground: boolean) => {
    if (!asBackground) {
      addLayerAndSelect(layer, false);
      return;
    }
    commitDoc((prev) => {
      const idx0 = prev.layers[0];
      if (idx0 && idx0.type === "image" && !idx0.src.includes("/logo/")) {
        const nextLayers = [...prev.layers];
        nextLayers[0] = { ...layer, id: idx0.id };
        return { ...prev, layers: nextLayers };
      }
      return { ...prev, layers: [layer, ...prev.layers] };
    });
    setSelectedLayerId(layer.id);
    setInspectorTab("layer");
  };

  const handleUploadFile = async (file: File, asBackground: boolean) => {
    try {
      const dataUrl = await readCompressedImageDataUrl(file);
      const layer = createPhotoLayer(
        dataUrl,
        asBackground ? doc.width : Math.round(doc.width * 0.72),
        asBackground ? doc.height : Math.round(doc.height * 0.45),
        file.name.replace(/\.[^.]+$/, "").slice(0, 24) || "Fotografia"
      );
      if (!asBackground) {
        layer.x = Math.round((doc.width - layer.width) / 2);
        layer.y = Math.round((doc.height - layer.height) / 2);
      }
      replaceBackdropOrAdd(layer, asBackground);
    } catch (err) {
      setStatusMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Erro ao carregar foto.",
      });
    }
  };

  const handleAddPhotoFromLibrary = (src: string, asBackground: boolean, label?: string) => {
    const layer = createPhotoLayer(
      src,
      asBackground ? doc.width : Math.round(doc.width * 0.72),
      asBackground ? doc.height : Math.round(doc.height * 0.45),
      label || "Foto X-Motion"
    );
    if (!asBackground) {
      layer.x = Math.round((doc.width - layer.width) / 2);
      layer.y = Math.round((doc.height - layer.height) / 2);
    }
    replaceBackdropOrAdd(layer, asBackground);
  };

  const handleLoadExistingRecipe = (recipe: ExistingContentRecipeMeta) => {
    if (editRevisionRef.current > savedRevisionRef.current) {
      void persistSnapshot(docRef.current, editRevisionRef.current, targetRef.current, false);
    }

    const recipeKey = `recipe:${recipe.id}`;
    const sessionDraft = sessionDraftsRef.current.get(recipeKey);
    const pendingDraft = readPendingDraftsMap()[recipeKey];
    const savedMatch = findSavedSlideForRecipe(postsRef.current, recipe);

    let loaded: StudioDocument;
    let nextTarget: StudioTargetState;
    let needsAutoSync = false;

    if (sessionDraft?.dirty) {
      loaded = structuredClone(sessionDraft.doc);
      nextTarget = sessionDraft.target;
      needsAutoSync = true;
    } else if (pendingDraft?.dirty && pendingDraft.doc) {
      loaded = structuredClone(pendingDraft.doc);
      nextTarget = pendingDraft.target ?? (
        savedMatch
          ? { postId: savedMatch.post.id, slideIndex: savedMatch.slideIndex, saveMode: "replace" }
          : { postId: "__new__", slideIndex: 0, saveMode: "replace" }
      );
      needsAutoSync = true;
    } else if (savedMatch?.mediaItem.studioDoc) {
      loaded = {
        ...structuredClone(savedMatch.mediaItem.studioDoc),
        sourceRecipeId: recipe.id,
      };
      nextTarget = {
        postId: savedMatch.post.id,
        slideIndex: savedMatch.slideIndex,
        saveMode: "replace",
      };
    } else if (sessionDraft) {
      loaded = { ...structuredClone(sessionDraft.doc), sourceRecipeId: recipe.id };
      nextTarget = sessionDraft.target;
    } else {
      loaded = recipe.build();
      nextTarget = savedMatch
        ? { postId: savedMatch.post.id, slideIndex: savedMatch.slideIndex, saveMode: "replace" }
        : { postId: "__new__", slideIndex: 0, saveMode: "replace" };
    }

    docRef.current = loaded;
    setDoc(loaded);
    setPast([]);
    setFuture([]);
    updateTarget(nextTarget);

    if (needsAutoSync) {
      const nextRev = editRevisionRef.current + 1;
      editRevisionRef.current = nextRev;
      setEditRevision(nextRev);
      setAutoSaveState("pending");
    } else {
      savedRevisionRef.current = editRevisionRef.current;
      setAutoSaveState(savedMatch?.mediaItem.studioDoc ? "saved" : "idle");
    }

    const titleLayer = loaded.layers.find((l) => l.type === "text" && l.name.includes("Título"));
    setSelectedLayerId(titleLayer?.id ?? loaded.layers[0]?.id ?? null);
    setInspectorTab("layer");
    setShowSafeZones(loaded.preset === "story");
    setZoomPct(loaded.preset === "story" ? 36 : 44);

    if (savedMatch) {
      setStatusMsg({
        type: "ok",
        text:
          savedMatch.mediaItem.studioDoc || sessionDraft || pendingDraft
            ? `Versão guardada de "${recipe.label}" carregada (gravação automática ativa).`
            : `"${recipe.label}" carregado para edição (gravação automática ativa no slide #${savedMatch.slideIndex + 1} de "${savedMatch.post.title}").`,
      });
      return;
    }

    setStatusMsg({
      type: "ok",
      text: `"${recipe.label}" carregado com gravação automática ativa.`,
    });
  };

  const handleResetToOriginalRecipe = () => {
    if (!activeSourceRecipe) return;
    const resetDoc = activeSourceRecipe.build();
    commitDoc(() => resetDoc);
    const titleLayer = resetDoc.layers.find((l) => l.type === "text" && l.name.includes("Título"));
    setSelectedLayerId(titleLayer?.id ?? resetDoc.layers[0]?.id ?? null);
    setShowSafeZones(resetDoc.preset === "story");
    setZoomPct(resetDoc.preset === "story" ? 36 : 44);
    setStatusMsg({
      type: "ok",
      text: `Composição original de "${activeSourceRecipe.label}" reposta.`,
    });
  };

  const handleApplyTemplate = (tpl: StudioTemplateMeta) => {
    const existingPhoto = doc.layers.find(
      (l): l is Extract<StudioLayer, { type: "image" }> =>
        l.type === "image" && !l.src.includes("/logo/")
    );
    const built = tpl.build({ imageSrc: existingPhoto?.src });
    commitDoc(() => built);
    setSelectedLayerId(built.layers[built.layers.length - 1]?.id ?? null);
    setShowSafeZones(built.preset === "story");
    setZoomPct(built.preset === "story" ? 36 : 44);
    setStatusMsg({ type: "ok", text: `Modelo "${tpl.name}" aplicado.` });
  };

  const handlePresetChange = (nextPreset: StudioAspectPreset) => {
    commitDoc((prev) => resizeStudioDocumentPreset(prev, nextPreset));
    setShowSafeZones(nextPreset === "story");
    setZoomPct(nextPreset === "story" ? 36 : 44);
  };

  const handleDownloadPng = async () => {
    setIsExporting(true);
    setStatusMsg(null);
    try {
      const exported = await exportStudioDocumentDataUrl(doc, "download-png");
      const a = document.createElement("a");
      a.href = exported.dataUrl;
      const slug = doc.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 32) || "xmotion";
      a.download = `${slug}-${doc.width}x${doc.height}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setStatusMsg({ type: "ok", text: `PNG exportado (${doc.width}×${doc.height}px).` });
    } catch (err) {
      setStatusMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Não foi possível exportar a imagem.",
      });
    } finally {
      setIsExporting(false);
    }
  };

  const selectedTargetPost = useMemo(
    () => posts.find((p) => p.id === targetPostId) ?? null,
    [posts, targetPostId]
  );

  const handleSaveToXflow = async () => {
    await persistSnapshot(docRef.current, editRevisionRef.current, targetRef.current, true);
  };

  const handleBack = () => {
    if (editRevisionRef.current > savedRevisionRef.current) {
      void persistSnapshot(docRef.current, editRevisionRef.current, targetRef.current, false);
    }
    onBackFromStudio?.();
  };

  const scale = zoomPct / 100;
  const displayW = Math.round(doc.width * scale);
  const displayH = Math.round(doc.height * scale);

  return (
    <div className="space-y-4">
      {/* Studio Top Bar */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#0b0d0e] p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {onBackFromStudio ? (
            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] px-2.5 py-1.5 text-xs text-[#a9adae] hover:text-[#f1ede5] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar
            </button>
          ) : null}

          <input
            type="text"
            value={doc.name}
            onChange={(e) => {
              const name = e.target.value;
              const next = { ...docRef.current, name };
              docRef.current = next;
              setDoc(next);
              markDirtyChange(next);
            }}
            aria-label="Nome do projeto visual"
            className="w-44 sm:w-56 rounded-lg border border-white/[0.1] bg-[#050606] px-2.5 py-1.5 text-xs font-semibold text-[#f1ede5] focus:border-[#d3a548] focus:outline-none"
          />

          <div className="inline-flex rounded-lg border border-white/[0.1] bg-[#050606] p-0.5">
            {(Object.keys(STUDIO_CANVAS_PRESETS) as StudioAspectPreset[]).map((key) => {
              const p = STUDIO_CANVAS_PRESETS[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handlePresetChange(key)}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-colors",
                    doc.preset === key
                      ? "bg-[#1f1b14] text-[#f7d46d]"
                      : "text-[#8a9092] hover:text-[#f1ede5]"
                  )}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={handleUndo}
              disabled={past.length === 0}
              title="Desfazer (Ctrl+Z)"
              className="rounded-lg border border-white/[0.1] p-1.5 text-[#a9adae] hover:text-white disabled:opacity-35 cursor-pointer"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={future.length === 0}
              title="Refazer (Ctrl+Y)"
              className="rounded-lg border border-white/[0.1] p-1.5 text-[#a9adae] hover:text-white disabled:opacity-35 cursor-pointer"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-[#050606] px-2 py-1 text-[11px] text-[#a9adae]">
            <button
              type="button"
              onClick={() => setZoomPct((z) => Math.max(22, z - 6))}
              className="hover:text-white cursor-pointer"
              title="Reduzir zoom"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="w-9 text-center font-mono">{zoomPct}%</span>
            <button
              type="button"
              onClick={() => setZoomPct((z) => Math.min(85, z + 6))}
              className="hover:text-white cursor-pointer"
              title="Aumentar zoom"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowSafeZones((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer",
              showSafeZones
                ? "border-[#d3a548]/45 bg-[#1f1b14] text-[#f7d46d]"
                : "border-white/[0.1] text-[#8a9092] hover:text-[#f1ede5]"
            )}
          >
            <Eye className="h-3.5 w-3.5" />
            Zonas IG
          </button>

          {activeSourceRecipe ? (
            <button
              type="button"
              onClick={handleResetToOriginalRecipe}
              title="Repor a composição original deste conteúdo"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] px-2.5 py-1.5 text-[11px] font-semibold text-[#a9adae] hover:border-[#d3a548]/40 hover:text-[#f1ede5] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Repor original
            </button>
          ) : null}
        </div>

        {/* Save target + export buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {autoSaveState !== "idle" ? (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium",
                autoSaveState === "saving"
                  ? "border-[#d3a548]/40 bg-[#1f1b14] text-[#f7d46d]"
                  : autoSaveState === "pending"
                    ? "border-white/[0.12] bg-white/[0.04] text-[#d4d0c5]"
                    : autoSaveState === "saved"
                      ? "border-emerald-500/35 bg-emerald-950/40 text-emerald-200"
                      : "border-red-500/40 bg-red-950/40 text-red-200"
              )}
            >
              {autoSaveState === "saving" ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin" />
                  A guardar...
                </>
              ) : autoSaveState === "pending" ? (
                "Alterações por guardar..."
              ) : autoSaveState === "saved" ? (
                <>
                  <Check className="h-3 w-3" />
                  Guardado automaticamente{lastSavedAtLabel ? ` · ${lastSavedAtLabel}` : ""}
                </>
              ) : (
                "Erro na gravação automática"
              )}
            </span>
          ) : null}

          <select
            value={targetPostId}
            onChange={(e) => {
              const nextId = e.target.value;
              const found = postsRef.current.find((p) => p.id === nextId);
              updateTarget({
                postId: nextId,
                slideIndex: 0,
                saveMode: found && found.mediaItems.length > 0 ? "replace" : "replace",
              });
            }}
            aria-label="Destino no plano"
            className="max-w-[210px] rounded-lg border border-white/[0.12] bg-[#050606] px-2.5 py-1.5 text-xs text-[#f1ede5]"
          >
            <option value="__new__">+ Criar nova publicação / Story</option>
            {posts.map((p) => (
              <option key={p.id} value={p.id}>
                [{p.format === "story" ? "Story" : "Post"}] {p.title}
              </option>
            ))}
          </select>

          {selectedTargetPost && selectedTargetPost.mediaItems.length > 0 ? (
            <select
              value={saveMode === "append" ? "__append__" : String(targetSlideIdx)}
              onChange={(e) => {
                if (e.target.value === "__append__") {
                  updateTarget({
                    postId: targetRef.current.postId,
                    slideIndex: targetRef.current.slideIndex,
                    saveMode: "append",
                  });
                } else {
                  updateTarget({
                    postId: targetRef.current.postId,
                    slideIndex: Number(e.target.value),
                    saveMode: "replace",
                  });
                }
              }}
              aria-label="Slide de destino"
              className="rounded-lg border border-white/[0.12] bg-[#050606] px-2.5 py-1.5 text-xs text-[#f1ede5]"
            >
              <option value="__append__">+ Novo slide (#{selectedTargetPost.mediaItems.length + 1})</option>
              {selectedTargetPost.mediaItems.map((m, idx) => (
                <option key={m.id} value={String(idx)}>
                  Substituir slide #{idx + 1}
                </option>
              ))}
            </select>
          ) : null}

          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={isExporting}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#050606] px-3 py-1.5 text-xs font-semibold text-[#f1ede5] hover:border-[#d3a548]/50 disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#d3a548]" />
            PNG
          </button>

          <button
            type="button"
            onClick={handleSaveToXflow}
            disabled={isExporting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#d3a548] px-3.5 py-1.5 text-xs font-semibold text-[#050606] hover:bg-[#e1b75f] disabled:opacity-50 cursor-pointer"
          >
            {isExporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            Guardar no X-Flow
          </button>
        </div>
      </div>

      {statusMsg ? (
        <div
          className={cn(
            "rounded-xl border px-4 py-2 text-xs font-medium flex items-center justify-between gap-2",
            statusMsg.type === "ok"
              ? "border-emerald-500/35 bg-emerald-950/35 text-emerald-200"
              : "border-red-500/35 bg-red-950/35 text-red-200"
          )}
        >
          <span className="inline-flex items-center gap-1.5">
            {statusMsg.type === "ok" ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            {statusMsg.text}
          </span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="underline opacity-80 hover:opacity-100 cursor-pointer"
          >
            Fechar
          </button>
        </div>
      ) : null}

      {/* 3-Column Studio Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left Sidebar: Templates / Elements / Photos / Layers */}
        <div className="xl:col-span-3">
          <StudioLibrarySidebar
            activeLeftTab={leftTab}
            onChangeLeftTab={setLeftTab}
            layers={doc.layers}
            selectedLayerId={selectedLayerId}
            libraryAssets={libraryAssets}
            savedRecipeIds={savedRecipeIds}
            onApplyTemplate={handleApplyTemplate}
            onLoadExistingRecipe={handleLoadExistingRecipe}
            onAddText={(kind) => {
              if (kind === "title") {
                addLayerAndSelect(
                  createTextLayer("Novo título X-Motion", {
                    y: Math.round(doc.height * 0.62),
                    fontSize: 70,
                    fontWeight: 800,
                  })
                );
              } else if (kind === "subtitle") {
                addLayerAndSelect(
                  createTextLayer("Acabamento ao detalhe em Barcelos.", {
                    name: "Subtítulo",
                    y: Math.round(doc.height * 0.78),
                    height: 60,
                    fontSize: 32,
                    fontWeight: 500,
                    color: "#d4d0c5",
                  })
                );
              } else {
                addLayerAndSelect(
                  createTextLayer("NOVO PROJETO", {
                    name: "Etiqueta",
                    y: Math.round(doc.height * 0.56),
                    height: 36,
                    fontSize: 20,
                    fontWeight: 600,
                    color: "#c5aa79",
                    letterSpacing: 4,
                    uppercase: true,
                    shadow: false,
                  })
                );
              }
            }}
            onAddLogo={(variant) => addLayerAndSelect(createLogoLayer(variant))}
            onAddPlate={() => addLayerAndSelect(createLicensePlateLayer(doc.width, doc.height))}
            onAddShape={(kind) =>
              addLayerAndSelect(
                kind === "line"
                  ? {
                      id: uidStudio("line"),
                      type: "shape",
                      shapeKind: "line",
                      name: "Filete dourado",
                      x: 64,
                      y: Math.round(doc.height * 0.82),
                      width: 64,
                      height: 4,
                      rotation: 0,
                      opacity: 0.85,
                      visible: true,
                      locked: false,
                      fill: "#c5aa79",
                      stroke: "",
                      strokeWidth: 0,
                      borderRadius: 0,
                    }
                  : {
                      id: uidStudio("rect"),
                      type: "shape",
                      shapeKind: "rect",
                      name: "Bloco",
                      x: 64,
                      y: Math.round(doc.height * 0.68),
                      width: 460,
                      height: 160,
                      rotation: 0,
                      opacity: 0.78,
                      visible: true,
                      locked: false,
                      fill: "#0d0f0e",
                      stroke: "#c5aa79",
                      strokeWidth: 1,
                      borderRadius: 0,
                    }
              )
            }
            onAddPhoto={handleAddPhotoFromLibrary}
            onUploadFile={handleUploadFile}
            onSelectLayer={(id) => {
              setSelectedLayerId(id);
              setInspectorTab("layer");
            }}
            onToggleLayerVisibility={(id) =>
              commitDoc((prev) => ({
                ...prev,
                layers: prev.layers.map((l) =>
                  l.id === id ? { ...l, visible: !l.visible } : l
                ),
              }))
            }
            onReorderLayer={(id, dir) =>
              commitDoc((prev) => ({
                ...prev,
                layers: reorderStudioLayer(prev.layers, id, dir),
              }))
            }
            onDeleteLayer={(id) => {
              commitDoc((prev) => ({
                ...prev,
                layers: prev.layers.filter((l) => l.id !== id),
              }));
              if (selectedLayerId === id) setSelectedLayerId(null);
            }}
          />
        </div>

        {/* Center Interactive Stage */}
        <div className="xl:col-span-6 rounded-2xl border border-white/[0.08] bg-[#050606] p-4 flex flex-col items-center justify-center min-h-[720px] overflow-auto">
          <div className="mb-2 flex items-center gap-3 text-[11px] text-[#8a9092]">
            <span>
              {STUDIO_CANVAS_PRESETS[doc.preset].aspectLabel}
            </span>
            <span>·</span>
            <span>Arrasta, redimensiona pelos cantos ou roda no topo</span>
          </div>

          <div
            ref={stageRef}
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={handleStagePointerUp}
            onDoubleClick={() => {
              if (selectedLayer?.type === "text") {
                setInspectorTab("layer");
                setTimeout(() => textInputRef.current?.focus(), 20);
              }
            }}
            style={{ width: displayW, height: displayH }}
            className="relative select-none touch-none shadow-2xl ring-1 ring-white/15 bg-[#0d0f0e] shrink-0"
          >
            <canvas ref={canvasRef} className="w-full h-full block pointer-events-none" />

            {/* Magnetic alignment guides */}
            {guides.map((g, idx) =>
              g.axis === "x" ? (
                <div
                  key={`gx-${idx}`}
                  style={{ left: `${(g.position / doc.width) * 100}%` }}
                  className="absolute inset-y-0 w-px bg-[#d3a548] pointer-events-none z-20"
                />
              ) : (
                <div
                  key={`gy-${idx}`}
                  style={{ top: `${(g.position / doc.height) * 100}%` }}
                  className="absolute inset-x-0 h-px bg-[#d3a548] pointer-events-none z-20"
                />
              )
            )}

            {/* Safe zone guides (Stories 9:16 & 64px side margins) */}
            {showSafeZones ? (
              <div className="absolute inset-0 pointer-events-none z-10">
                {doc.preset === "story" ? (
                  <>
                    <div
                      style={{ height: `${(210 / doc.height) * 100}%` }}
                      className="absolute inset-x-0 top-0 border-b border-dashed border-[#f7d46d]/55 bg-black/25 flex items-end justify-center pb-1"
                    >
                      <span className="text-[9px] font-semibold uppercase tracking-wider text-[#f7d46d]/90">
                        Zona superior IG (210px)
                      </span>
                    </div>
                    <div
                      style={{ height: `${(200 / doc.height) * 100}%` }}
                      className="absolute inset-x-0 bottom-0 border-t border-dashed border-[#f7d46d]/55 bg-black/25 flex items-start justify-center pt-1"
                    >
                      <span className="text-[9px] font-semibold uppercase tracking-wider text-[#f7d46d]/90">
                        Zona inferior IG (200px)
                      </span>
                    </div>
                  </>
                ) : null}
                <div
                  style={{
                    left: `${(64 / doc.width) * 100}%`,
                    right: `${(64 / doc.width) * 100}%`,
                  }}
                  className="absolute inset-y-0 border-x border-dashed border-white/15"
                />
              </div>
            ) : null}

            {/* Active layer bounding box + handles */}
            {selectedLayer && selectedLayer.visible ? (
              <div
                style={{
                  left: `${(selectedLayer.x / doc.width) * 100}%`,
                  top: `${(selectedLayer.y / doc.height) * 100}%`,
                  width: `${(selectedLayer.width / doc.width) * 100}%`,
                  height: `${(Math.max(10, selectedLayer.height) / doc.height) * 100}%`,
                  transform: `rotate(${selectedLayer.rotation}deg)`,
                }}
                className="absolute border-2 border-[#d3a548] pointer-events-none z-30"
              >
                {!selectedLayer.locked ? (
                  <>
                    {/* Rotate stem */}
                    <button
                      type="button"
                      onPointerDown={(e) => handleHandlePointerDown(e, "rotate", selectedLayer)}
                      title="Rodar camada"
                      className="pointer-events-auto absolute -top-7 left-1/2 -translate-x-1/2 h-5 w-5 rounded-full bg-[#d3a548] text-[#050606] flex items-center justify-center shadow cursor-grab"
                    >
                      <RotateCw className="h-3 w-3" />
                    </button>

                    {/* Corner resize handles */}
                    {(
                      [
                        ["nw", "-top-1.5 -left-1.5 cursor-nwse-resize"],
                        ["ne", "-top-1.5 -right-1.5 cursor-nesw-resize"],
                        ["sw", "-bottom-1.5 -left-1.5 cursor-nesw-resize"],
                        ["se", "-bottom-1.5 -right-1.5 cursor-nwse-resize"],
                      ] as const
                    ).map(([h, cls]) => (
                      <button
                        key={h}
                        type="button"
                        aria-label={`Redimensionar ${h}`}
                        onPointerDown={(e) => handleHandlePointerDown(e, h, selectedLayer)}
                        className={cn(
                          "pointer-events-auto absolute h-3 w-3 rounded-sm bg-white border border-[#050606] shadow",
                          cls
                        )}
                      />
                    ))}

                    {/* Right width handle (handy for text wrap width) */}
                    <button
                      type="button"
                      aria-label="Ajustar largura"
                      onPointerDown={(e) => handleHandlePointerDown(e, "e", selectedLayer)}
                      className="pointer-events-auto absolute top-1/2 -right-1.5 -translate-y-1/2 h-5 w-2 rounded-full bg-[#d3a548] border border-[#050606] cursor-ew-resize"
                    />
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        {/* Right Inspector */}
        <div className="xl:col-span-3">
          <StudioInspectorPanel
            doc={doc}
            selectedLayer={selectedLayer}
            inspectorTab={inspectorTab}
            onChangeTab={setInspectorTab}
            onUpdateLayer={updateLayer}
            onUpdateBackground={(patch) =>
              commitDoc((prev) => ({
                ...prev,
                background: { ...prev.background, ...patch },
              }))
            }
            onReorderLayer={(id, dir) =>
              commitDoc((prev) => ({
                ...prev,
                layers: reorderStudioLayer(prev.layers, id, dir),
              }))
            }
            onDuplicateLayer={(id) => {
              const dup = duplicateStudioLayer(doc.layers, id);
              commitDoc((prev) => ({ ...prev, layers: dup.layers }));
              if (dup.duplicatedId) setSelectedLayerId(dup.duplicatedId);
            }}
            onDeleteLayer={(id) => {
              commitDoc((prev) => ({
                ...prev,
                layers: prev.layers.filter((l) => l.id !== id),
              }));
              if (selectedLayerId === id) setSelectedLayerId(null);
            }}
            textInputRef={textInputRef}
          />
        </div>
      </div>
    </div>
  );
}
