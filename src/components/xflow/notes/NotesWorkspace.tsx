"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Copy,
  Folder,
  FolderPlus,
  LayoutGrid,
  List,
  Lock,
  Pin,
  Plus,
  RotateCcw,
  Search,
  SquarePen,
  StickyNote,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  backspaceBodyLineStart,
  countChecklistProgress,
  extractNotePreview,
  formatNoteTimestampPt,
  formatShortNoteDatePt,
  groupNotesByAppleSections,
  parseBodyLines,
  pasteLinesAt,
  serializeBodyLines,
  splitBodyLineAt,
  type ParsedLineKind,
} from "@/domains/notes/helpers";
import type {
  NoteFolder,
  NoteItem,
  NoteSmartFolder,
} from "@/domains/notes/types";
import {
  createNoteAction,
  createNoteFolderAction,
  deleteNoteFolderAction,
  deleteNotePermanentlyAction,
  emptyNotesTrashAction,
  moveNoteToTrashAction,
  renameNoteFolderAction,
  restoreNoteFromTrashAction,
  updateNoteAction,
} from "@/app/actions/notes";
import { cn } from "@/lib/utils";

interface NotesWorkspaceProps {
  initialFolders: NoteFolder[];
  initialNotes: NoteItem[];
  vehicles: { id: string; label: string; customerId: string | null }[];
  customers: { id: string; name: string }[];
  currentUserId: string;
}

type ActiveFolderSelection =
  | { kind: "smart"; key: NoteSmartFolder }
  | { kind: "custom"; folderId: string };

type MobilePane = "folders" | "list" | "editor";

export function NotesWorkspace({
  initialFolders,
  initialNotes,
  vehicles,
  customers,
  currentUserId,
}: NotesWorkspaceProps) {
  const [folders, setFolders] = useState<NoteFolder[]>(initialFolders);
  const [notes, setNotes] = useState<NoteItem[]>(initialNotes);
  const [activeFolder, setActiveFolder] = useState<ActiveFolderSelection>({
    kind: "smart",
    key: "all",
  });
  const [viewMode, setViewMode] = useState<"list" | "gallery">("list");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(
    () => initialNotes.find((n) => !n.deletedAt)?.id ?? null
  );
  const [mobilePane, setMobilePane] = useState<MobilePane>("list");

  // Pastas inline
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");

  // Estado do editor & auto-save
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [statusError, setStatusError] = useState<string | null>(null);
  const [styleMenuOpen, setStyleMenuOpen] = useState(false);
  const [officeMenuOpen, setOfficeMenuOpen] = useState(false);
  const [copiedNote, setCopiedNote] = useState(false);
  const [confirmPermanentId, setConfirmPermanentId] = useState<string | null>(null);
  const [focusedLineIdx, setFocusedLineIdx] = useState<number>(0);
  const [creatingNote, setCreatingNote] = useState(false);

  const titleInputRef = useRef<HTMLInputElement>(null);
  const lineInputRefs = useRef<Map<number, HTMLInputElement>>(new Map());
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightSaveRef = useRef(false);
  const editVersionRef = useRef<Map<string, number>>(new Map());
  const pendingPatchRef = useRef<{
    noteId: string;
    patch: { title?: string; body?: string };
  } | null>(null);

  const activeNotes = useMemo(
    () => notes.filter((n) => !n.deletedAt),
    [notes]
  );
  const trashedNotes = useMemo(
    () => notes.filter((n) => Boolean(n.deletedAt)),
    [notes]
  );

  const folderCounts = useMemo(() => {
    const customMap = new Map<string, number>();
    let pinned = 0;
    let checklists = 0;
    let unfiled = 0;
    for (const n of activeNotes) {
      if (n.pinned) pinned += 1;
      if (countChecklistProgress(n.body).pending > 0) checklists += 1;
      if (!n.folderId) unfiled += 1;
      else customMap.set(n.folderId, (customMap.get(n.folderId) ?? 0) + 1);
    }
    return {
      all: activeNotes.length,
      pinned,
      checklists,
      unfiled,
      trash: trashedNotes.length,
      customMap,
    };
  }, [activeNotes, trashedNotes]);

  const folderTitle = useMemo(() => {
    if (activeFolder.kind === "custom") {
      return folders.find((f) => f.id === activeFolder.folderId)?.name ?? "Pasta";
    }
    switch (activeFolder.key) {
      case "all":
        return "Todas as Notas";
      case "pinned":
        return "Afixadas";
      case "checklists":
        return "Com Tarefas";
      case "unfiled":
        return "Notas Rápidas";
      case "trash":
        return "Apagadas";
    }
  }, [activeFolder, folders]);

  const filteredNotes = useMemo(() => {
    const base =
      activeFolder.kind === "smart" && activeFolder.key === "trash"
        ? trashedNotes
        : activeNotes.filter((n) => {
            if (activeFolder.kind === "custom") {
              return n.folderId === activeFolder.folderId;
            }
            switch (activeFolder.key) {
              case "all":
                return true;
              case "pinned":
                return n.pinned;
              case "checklists":
                return countChecklistProgress(n.body).total > 0;
              case "unfiled":
                return !n.folderId;
              default:
                return true;
            }
          });

    const query = searchQuery.trim().toLowerCase();
    const searched = query
      ? base.filter((n) =>
          [n.title, n.body, n.vehicleLabel, n.customerName, n.folderName]
            .filter(Boolean)
            .some((field) => field!.toLowerCase().includes(query))
        )
      : base;

    return [...searched].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [activeFolder, activeNotes, trashedNotes, searchQuery]);

  const groupedNotes = useMemo(
    () => groupNotesByAppleSections(filteredNotes),
    [filteredNotes]
  );

  const selectedNote = useMemo(
    () => notes.find((n) => n.id === selectedNoteId) ?? null,
    [notes, selectedNoteId]
  );

  const parsedLines = useMemo(
    () => (selectedNote ? parseBodyLines(selectedNote.body) : []),
    [selectedNote]
  );

  const checklistStats = useMemo(
    () => (selectedNote ? countChecklistProgress(selectedNote.body) : { total: 0, done: 0, pending: 0 }),
    [selectedNote]
  );

  const flushPendingSave = async () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (inFlightSaveRef.current) return;
    const pending = pendingPatchRef.current;
    if (!pending) return;

    inFlightSaveRef.current = true;
    try {
      while (pendingPatchRef.current) {
        const nextPending = pendingPatchRef.current;
        pendingPatchRef.current = null;
        const sentVersion = editVersionRef.current.get(nextPending.noteId) ?? 0;
        setSaveState("saving");
        const res = await updateNoteAction(nextPending.noteId, nextPending.patch);
        if (!res.ok) {
          setSaveState("error");
          setStatusError(res.error);
          break;
        }
        // Nunca sobrescrever title/body locais com respostas antigas enquanto o utilizador digita
        setNotes((prev) =>
          prev.map((n) =>
            n.id === res.note.id
              ? {
                  ...res.note,
                  title: n.title,
                  body: n.body,
                }
              : n
          )
        );
        const latestVersion = editVersionRef.current.get(nextPending.noteId) ?? 0;
        if (latestVersion === sentVersion && !pendingPatchRef.current) {
          setSaveState("saved");
        }
      }
    } finally {
      inFlightSaveRef.current = false;
    }
  };

  useEffect(() => {
    const handleBackgroundFlush = () => {
      if (document.visibilityState === "hidden" && pendingPatchRef.current) {
        void flushPendingSave();
      }
    };
    const handlePageHide = () => {
      if (pendingPatchRef.current) {
        void flushPendingSave();
      }
    };
    document.addEventListener("visibilitychange", handleBackgroundFlush);
    window.addEventListener("pagehide", handlePageHide);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      document.removeEventListener("visibilitychange", handleBackgroundFlush);
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, []);

  const scheduleAutoSave = (
    noteId: string,
    patch: { title?: string; body?: string }
  ) => {
    const existing = pendingPatchRef.current;
    if (existing && existing.noteId !== noteId) {
      void flushPendingSave();
    }
    const nextVersion = (editVersionRef.current.get(noteId) ?? 0) + 1;
    editVersionRef.current.set(noteId, nextVersion);
    pendingPatchRef.current = {
      noteId,
      patch: {
        ...(existing && existing.noteId === noteId ? existing.patch : {}),
        ...patch,
      },
    };
    setSaveState("saving");
    setStatusError(null);
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      void flushPendingSave();
    }, 800);
  };

  const handleSelectNote = (noteId: string) => {
    if (pendingPatchRef.current && pendingPatchRef.current.noteId !== noteId) {
      void flushPendingSave();
    }
    setSelectedNoteId(noteId);
    setConfirmPermanentId(null);
    setStyleMenuOpen(false);
    setMobilePane("editor");
  };

  const handleSelectFolder = (selection: ActiveFolderSelection) => {
    void flushPendingSave();
    setActiveFolder(selection);
    setStyleMenuOpen(false);
    setConfirmPermanentId(null);
    setMobilePane("list");
  };

  const handleCreateNote = async (withChecklist = false) => {
    if (creatingNote) return;
    await flushPendingSave();
    setCreatingNote(true);
    setStatusError(null);
    const targetFolderId =
      activeFolder.kind === "custom" ? activeFolder.folderId : null;
    const res = await createNoteAction({
      folderId: targetFolderId,
      title: "",
      body: withChecklist ? "- [ ] " : "",
      pinned: activeFolder.kind === "smart" && activeFolder.key === "pinned",
    });
    setCreatingNote(false);
    if (!res.ok) {
      setStatusError(res.error);
      return;
    }
    if (activeFolder.kind === "smart" && activeFolder.key === "trash") {
      setActiveFolder({ kind: "smart", key: "all" });
    }
    setNotes((prev) => [res.note, ...prev]);
    setSelectedNoteId(res.note.id);
    setSaveState("saved");
    setMobilePane("editor");
    setTimeout(() => {
      if (withChecklist) {
        setFocusedLineIdx(0);
        lineInputRefs.current.get(0)?.focus();
      } else {
        titleInputRef.current?.focus();
      }
    }, 30);
  };

  const updateLocalNoteAndSaveText = (
    noteId: string,
    patch: { title?: string; body?: string }
  ) => {
    const nowIso = new Date().toISOString();
    setNotes((prev) =>
      prev.map((n) =>
        n.id === noteId ? { ...n, ...patch, updatedAt: nowIso } : n
      )
    );
    scheduleAutoSave(noteId, patch);
  };

  const commitImmediatePatch = async (
    noteId: string,
    patch: Parameters<typeof updateNoteAction>[1]
  ) => {
    setSaveState("saving");
    setStatusError(null);
    const res = await updateNoteAction(noteId, patch);
    if (!res.ok) {
      setSaveState("error");
      setStatusError(res.error);
      return;
    }
    setNotes((prev) =>
      prev.map((n) =>
        n.id === res.note.id
          ? {
              ...res.note,
              title: n.title,
              body: n.body,
            }
          : n
      )
    );
    if (!pendingPatchRef.current) {
      setSaveState("saved");
    }
  };

  const handleMoveToTrash = async (note: NoteItem) => {
    if (pendingPatchRef.current?.noteId === note.id) {
      await flushPendingSave();
    }
    const res = await moveNoteToTrashAction(note.id);
    if (!res.ok) {
      setStatusError(res.error);
      return;
    }
    setNotes((prev) => prev.map((n) => (n.id === res.note.id ? res.note : n)));
    const nextCandidate = filteredNotes.find((n) => n.id !== note.id);
    setSelectedNoteId(nextCandidate?.id ?? null);
    if (!nextCandidate) setMobilePane("list");
  };

  const handleRestoreNote = async (noteId: string) => {
    const res = await restoreNoteFromTrashAction(noteId);
    if (!res.ok) {
      setStatusError(res.error);
      return;
    }
    setNotes((prev) => prev.map((n) => (n.id === res.note.id ? res.note : n)));
  };

  const handleDeletePermanently = async (noteId: string) => {
    const res = await deleteNotePermanentlyAction(noteId);
    if (!res.ok) {
      setStatusError(res.error);
      return;
    }
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
    setConfirmPermanentId(null);
    if (selectedNoteId === noteId) {
      setSelectedNoteId(null);
      setMobilePane("list");
    }
  };

  const handleEmptyTrash = async () => {
    const res = await emptyNotesTrashAction();
    if (!res.ok) {
      setStatusError(res.error);
      return;
    }
    setNotes((prev) => prev.filter((n) => !n.deletedAt || n.profileId !== currentUserId));
    setSelectedNoteId(null);
  };

  const handleCreateFolder = async () => {
    const trimmed = newFolderName.trim();
    if (!trimmed) {
      setCreatingFolder(false);
      return;
    }
    const res = await createNoteFolderAction(trimmed);
    if (!res.ok) {
      setStatusError(res.error);
      return;
    }
    setFolders((prev) => [...prev, res.folder]);
    setNewFolderName("");
    setCreatingFolder(false);
    setActiveFolder({ kind: "custom", folderId: res.folder.id });
    setMobilePane("list");
  };

  const handleRenameFolder = async (folderId: string) => {
    const trimmed = renameDraft.trim();
    if (!trimmed) {
      setRenamingFolderId(null);
      return;
    }
    const res = await renameNoteFolderAction(folderId, trimmed);
    if (!res.ok) {
      setStatusError(res.error);
      return;
    }
    setFolders((prev) => prev.map((f) => (f.id === folderId ? res.folder : f)));
    setNotes((prev) =>
      prev.map((n) =>
        n.folderId === folderId ? { ...n, folderName: res.folder.name } : n
      )
    );
    setRenamingFolderId(null);
  };

  const handleDeleteFolder = async (folderId: string) => {
    const res = await deleteNoteFolderAction(folderId);
    if (!res.ok) {
      setStatusError(res.error);
      return;
    }
    setFolders((prev) => prev.filter((f) => f.id !== folderId));
    setNotes((prev) =>
      prev.map((n) =>
        n.folderId === folderId ? { ...n, folderId: null, folderName: null } : n
      )
    );
    if (activeFolder.kind === "custom" && activeFolder.folderId === folderId) {
      setActiveFolder({ kind: "smart", key: "all" });
    }
  };

  const focusLine = (idx: number, offset?: number) => {
    setFocusedLineIdx(idx);
    requestAnimationFrame(() => {
      const el = lineInputRefs.current.get(idx);
      if (el) {
        el.focus();
        if (offset !== undefined) {
          const safe = Math.max(0, Math.min(offset, el.value.length));
          el.setSelectionRange(safe, safe);
        }
      }
    });
  };

  const commitParsedLines = (nextLines: ReturnType<typeof parseBodyLines>) => {
    if (!selectedNote) return;
    updateLocalNoteAndSaveText(selectedNote.id, {
      body: serializeBodyLines(nextLines),
    });
  };

  const applyEditorStyle = (style: ParsedLineKind) => {
    if (!selectedNote) return;
    const idx = Math.max(0, Math.min(focusedLineIdx, parsedLines.length - 1));
    const current = parsedLines[idx] ?? { kind: "plain" as const, text: "" };
    const next = [...parsedLines];
    const nextKind: ParsedLineKind =
      style === "checklist" && current.kind === "checklist" ? "plain" : style;
    next[idx] = {
      kind: nextKind,
      checked: nextKind === "checklist" ? false : undefined,
      text: current.text,
    };
    commitParsedLines(next);
    setStyleMenuOpen(false);
    focusLine(idx);
  };

  const insertCurrentTimestamp = () => {
    if (!selectedNote) return;
    const nowLabel = new Intl.DateTimeFormat("pt-PT", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Lisbon",
    }).format(new Date());
    const stamp = `${nowLabel} — `;
    const idx = Math.max(0, Math.min(focusedLineIdx, parsedLines.length - 1));
    const input = lineInputRefs.current.get(idx);
    const current = parsedLines[idx] ?? { kind: "plain" as const, text: "" };
    const start = input?.selectionStart ?? current.text.length;
    const end = input?.selectionEnd ?? current.text.length;
    const next = [...parsedLines];
    next[idx] = {
      ...current,
      text: current.text.slice(0, start) + stamp + current.text.slice(end),
    };
    commitParsedLines(next);
    focusLine(idx, start + stamp.length);
  };

  const handleCopyNote = () => {
    if (!selectedNote || typeof navigator === "undefined" || !navigator.clipboard) return;
    const text = [selectedNote.title.trim(), selectedNote.body.trim()]
      .filter(Boolean)
      .join("\n\n");
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopiedNote(true);
        setTimeout(() => setCopiedNote(false), 1800);
      })
      .catch(() => undefined);
  };

  const smartFolders: Array<{
    key: NoteSmartFolder;
    label: string;
    count: number;
    icon: React.ReactNode;
  }> = [
    {
      key: "all",
      label: "Todas as Notas",
      count: folderCounts.all,
      icon: <StickyNote className="h-4 w-4 text-[#d3a548]" />,
    },
    {
      key: "pinned",
      label: "Afixadas",
      count: folderCounts.pinned,
      icon: <Pin className="h-4 w-4 text-[#d3a548]" />,
    },
    {
      key: "checklists",
      label: "Com Tarefas",
      count: folderCounts.checklists,
      icon: <CheckCircle2 className="h-4 w-4 text-[#68a46b]" />,
    },
    {
      key: "unfiled",
      label: "Notas Rápidas",
      count: folderCounts.unfiled,
      icon: <Folder className="h-4 w-4 text-[#6e93b5]" />,
    },
    {
      key: "trash",
      label: "Apagadas",
      count: folderCounts.trash,
      icon: <Trash2 className="h-4 w-4 text-[#8a9092]" />,
    },
  ];

  return (
    <div className="flex flex-col gap-3">
      {statusError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-md border border-[#f05a50]/40 bg-[#f05a50]/10 px-3 py-2 text-xs text-[#f78e85]"
        >
          <span>{statusError}</span>
          <button
            type="button"
            onClick={() => setStatusError(null)}
            className="cursor-pointer rounded p-0.5 hover:bg-white/10"
            aria-label="Dispensar aviso"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="grid min-h-[calc(100vh-11.5rem)] grid-cols-1 overflow-hidden rounded-[18px] border border-white/[0.08] bg-[#101314] shadow-[0_24px_60px_rgba(0,0,0,0.45)] lg:grid-cols-[235px_315px_1fr]">
        {/* COLUNA 1: Pastas estilo Notas do iPhone */}
        <aside
          aria-label="Pastas de notas"
          className={cn(
            "flex flex-col border-b border-white/[0.06] bg-[#0b0d0e] lg:border-r lg:border-b-0",
            mobilePane === "folders" ? "flex" : "hidden lg:flex"
          )}
        >
          <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3.5">
            <span className="text-sm font-bold tracking-tight text-[#f1ede5]">
              Pastas
            </span>
            <button
              type="button"
              onClick={() => {
                setCreatingFolder(true);
                setNewFolderName("");
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-[#d3a548] hover:bg-[#d3a548]/10"
              aria-label="Nova pasta"
            >
              <FolderPlus className="h-4 w-4" />
              <span>Nova</span>
            </button>
          </div>

          <div className="flex flex-1 flex-col gap-1 overflow-y-auto p-2.5">
            {smartFolders.map((item) => {
              const selected =
                activeFolder.kind === "smart" && activeFolder.key === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() =>
                    handleSelectFolder({ kind: "smart", key: item.key })
                  }
                  className={cn(
                    "flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors",
                    selected
                      ? "bg-[#1f1b14] font-semibold text-[#f7d46d] ring-1 ring-[#d3a548]/35"
                      : "text-[#a9adae] hover:bg-white/[0.04] hover:text-[#f1ede5]"
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="font-mono text-[11px] text-[#8a9092] tabular-nums">
                    {item.count}
                  </span>
                </button>
              );
            })}

            <div className="mt-3 mb-1 px-2.5 text-[10px] font-bold uppercase tracking-wider text-[#747a7c]">
              As minhas pastas
            </div>

            {creatingFolder && (
              <div className="flex items-center gap-1.5 rounded-lg border border-[#d3a548]/40 bg-[#15191a] px-2 py-1.5">
                <Folder className="h-3.5 w-3.5 shrink-0 text-[#d3a548]" />
                <input
                  type="text"
                  autoFocus
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleCreateFolder();
                    } else if (e.key === "Escape") {
                      setCreatingFolder(false);
                    }
                  }}
                  placeholder="Nome da pasta…"
                  aria-label="Nome da nova pasta"
                  className="min-w-0 flex-1 bg-transparent text-xs text-[#f1ede5] placeholder-[#747a7c] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleCreateFolder()}
                  className="cursor-pointer rounded p-0.5 text-[#d3a548] hover:bg-white/10"
                  aria-label="Confirmar nova pasta"
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {folders.length === 0 && !creatingFolder ? (
              <p className="px-2.5 py-2 text-[11px] text-[#747a7c]">
                Sem pastas personalizadas. Cria pastas para separar oficina, compras ou ideias.
              </p>
            ) : (
              folders.map((folder) => {
                const selected =
                  activeFolder.kind === "custom" &&
                  activeFolder.folderId === folder.id;
                const count = folderCounts.customMap.get(folder.id) ?? 0;

                if (renamingFolderId === folder.id) {
                  return (
                    <div
                      key={folder.id}
                      className="flex items-center gap-1.5 rounded-lg border border-[#d3a548]/40 bg-[#15191a] px-2 py-1.5"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleRenameFolder(folder.id);
                          } else if (e.key === "Escape") {
                            setRenamingFolderId(null);
                          }
                        }}
                        className="min-w-0 flex-1 bg-transparent text-xs text-[#f1ede5] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void handleRenameFolder(folder.id)}
                        className="cursor-pointer text-[#d3a548]"
                        aria-label="Guardar nome da pasta"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                }

                return (
                  <div
                    key={folder.id}
                    className={cn(
                      "group flex items-center justify-between gap-1 rounded-lg px-2.5 py-2 text-xs transition-colors",
                      selected
                        ? "bg-[#1f1b14] font-semibold text-[#f7d46d] ring-1 ring-[#d3a548]/35"
                        : "text-[#a9adae] hover:bg-white/[0.04] hover:text-[#f1ede5]"
                    )}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        handleSelectFolder({ kind: "custom", folderId: folder.id })
                      }
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                    >
                      <Folder className="h-4 w-4 shrink-0 text-[#d3a548]" />
                      <span className="truncate">{folder.name}</span>
                    </button>
                    <div className="flex items-center gap-1">
                      <span className="font-mono text-[11px] text-[#8a9092] tabular-nums">
                        {count}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingFolderId(folder.id);
                          setRenameDraft(folder.name);
                        }}
                        className="hidden cursor-pointer rounded p-0.5 text-[#8a9092] hover:text-[#f1ede5] group-hover:inline-flex"
                        aria-label={`Renomear pasta ${folder.name}`}
                      >
                        <SquarePen className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteFolder(folder.id)}
                        className="hidden cursor-pointer rounded p-0.5 text-[#8a9092] hover:text-[#f05a50] group-hover:inline-flex"
                        aria-label={`Apagar pasta ${folder.name}`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* COLUNA 2: Lista / Galeria de Notas */}
        <section
          aria-label="Lista de notas"
          className={cn(
            "flex flex-col border-b border-white/[0.06] bg-[#101314] lg:border-r lg:border-b-0",
            mobilePane === "list" ? "flex" : "hidden lg:flex"
          )}
        >
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setMobilePane("folders")}
                className="inline-flex cursor-pointer items-center gap-0.5 rounded px-1.5 py-1 text-xs font-semibold text-[#d3a548] hover:bg-white/[0.05] lg:hidden"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Pastas</span>
              </button>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold text-[#f1ede5]">
                  {folderTitle}
                </h2>
                <span className="text-[11px] text-[#8a9092]">
                  {filteredNotes.length}{" "}
                  {filteredNotes.length === 1 ? "nota" : "notas"}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setViewMode((prev) => (prev === "list" ? "gallery" : "list"))
                }
                className="cursor-pointer rounded-md p-1.5 text-[#a9adae] hover:bg-white/[0.06] hover:text-[#f1ede5]"
                aria-label={
                  viewMode === "list"
                    ? "Mudar para vista galeria"
                    : "Mudar para vista lista"
                }
                title={viewMode === "list" ? "Vista galeria" : "Vista lista"}
              >
                {viewMode === "list" ? (
                  <LayoutGrid className="h-4 w-4" />
                ) : (
                  <List className="h-4 w-4" />
                )}
              </button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => void handleCreateNote(false)}
                disabled={creatingNote}
                aria-label="Nova nota"
              >
                <SquarePen className="h-3.5 w-3.5" />
                <span>Nova</span>
              </Button>
            </div>
          </div>

          <div className="border-b border-white/[0.05] px-3 py-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#8a9092]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Pesquisar apontamentos…"
                aria-label="Pesquisar notas"
                className="h-8 w-full rounded-lg border border-white/[0.08] bg-[#15191a] pr-3 pl-8 text-xs text-[#f1ede5] placeholder-[#747a7c] focus:border-[#d3a548] focus:outline-none"
              />
            </div>

            {activeFolder.kind === "smart" &&
              activeFolder.key === "trash" &&
              trashedNotes.length > 0 && (
                <div className="mt-2 flex items-center justify-between gap-2 rounded-md border border-white/[0.06] bg-[#15191a] px-2.5 py-1.5 text-[11px] text-[#a9adae]">
                  <span>Eliminadas após 30 dias</span>
                  <button
                    type="button"
                    onClick={() => void handleEmptyTrash()}
                    className="cursor-pointer font-semibold text-[#f05a50] hover:underline"
                  >
                    Esvaziar lixo
                  </button>
                </div>
              )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
            {filteredNotes.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 px-4 py-12 text-center">
                <StickyNote className="h-9 w-9 text-[#d3a548]/50" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#f1ede5]">
                    {searchQuery.trim()
                      ? "Nenhuma nota encontrada"
                      : "Sem notas nesta pasta"}
                  </p>
                  <p className="text-xs text-[#8a9092]">
                    Cria apontamentos rápidos ou listas de verificação para não esqueceres nada.
                  </p>
                </div>
                {!(activeFolder.kind === "smart" && activeFolder.key === "trash") && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void handleCreateNote(false)}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Criar primeira nota</span>
                  </Button>
                )}
              </div>
            ) : viewMode === "gallery" ? (
              <div className="grid grid-cols-2 gap-2">
                {filteredNotes.map((note) => {
                  const preview = extractNotePreview(note);
                  const selected = note.id === selectedNoteId;
                  const progress = countChecklistProgress(note.body);
                  return (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => handleSelectNote(note.id)}
                      className={cn(
                        "flex h-36 cursor-pointer flex-col justify-between rounded-xl border p-3 text-left transition-all",
                        selected
                          ? "border-[#d3a548]/60 bg-[#1f1b14]"
                          : "border-white/[0.08] bg-[#141819] hover:border-white/20"
                      )}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate text-xs font-bold text-[#f1ede5]">
                            {preview.displayTitle}
                          </span>
                          {note.pinned && (
                            <Pin className="h-3 w-3 shrink-0 text-[#d3a548]" />
                          )}
                        </div>
                        <p className="line-clamp-3 text-[11px] leading-relaxed text-[#a9adae]">
                          {preview.snippet}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-1 text-[10px] text-[#8a9092]">
                        <span>{formatShortNoteDatePt(note.updatedAt)}</span>
                        {progress.total > 0 && (
                          <span className="rounded bg-[#d3a548]/15 px-1.5 py-0.5 font-mono text-[#f7d46d]">
                            {progress.done}/{progress.total}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {groupedNotes.map((group) => (
                  <div key={group.key} className="flex flex-col gap-1">
                    <div className="px-2 pt-1 text-[10px] font-bold uppercase tracking-wider text-[#8a9092]">
                      {group.label}
                    </div>
                    {group.items.map((note) => {
                      const preview = extractNotePreview(note);
                      const selected = note.id === selectedNoteId;
                      const progress = countChecklistProgress(note.body);
                      return (
                        <button
                          key={note.id}
                          type="button"
                          onClick={() => handleSelectNote(note.id)}
                          className={cn(
                            "flex w-full cursor-pointer flex-col gap-1 rounded-xl border px-3 py-2.5 text-left transition-all",
                            selected
                              ? "border-[#d3a548]/55 bg-[#d3a548]/15"
                              : "border-transparent bg-[#141819]/60 hover:bg-white/[0.04]"
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-bold text-[#f1ede5]">
                              {preview.displayTitle}
                            </span>
                            <div className="flex shrink-0 items-center gap-1">
                              {note.isShared && (
                                <Users
                                  className="h-3 w-3 text-[#6e93b5]"
                                  aria-label="Partilhada com equipa"
                                />
                              )}
                              {note.pinned && (
                                <Pin className="h-3 w-3 text-[#d3a548]" />
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-[#a9adae]">
                            <span className="shrink-0 font-medium text-[#8a9092]">
                              {formatShortNoteDatePt(note.updatedAt)}
                            </span>
                            <span className="truncate">{preview.snippet}</span>
                          </div>
                          {(progress.total > 0 ||
                            note.vehicleLabel ||
                            note.folderName) && (
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                              {progress.total > 0 && (
                                <span className="inline-flex items-center gap-1 rounded bg-[#d3a548]/15 px-1.5 py-0.5 font-mono text-[#f7d46d]">
                                  <CheckCircle2 className="h-2.5 w-2.5" />
                                  {progress.done}/{progress.total}
                                </span>
                              )}
                              {note.folderName && (
                                <span className="inline-flex items-center gap-1 rounded bg-white/[0.06] px-1.5 py-0.5 text-[#a9adae]">
                                  <Folder className="h-2.5 w-2.5 text-[#d3a548]" />
                                  {note.folderName}
                                </span>
                              )}
                              {note.vehicleLabel && (
                                <span className="truncate rounded bg-[#6e93b5]/15 px-1.5 py-0.5 text-[#9fc0dd]">
                                  {note.vehicleLabel}
                                </span>
                              )}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* COLUNA 3: Editor Apple Notes */}
        <main
          aria-label="Editor de nota"
          className={cn(
            "flex min-w-0 flex-col bg-[#101314]",
            mobilePane === "editor" ? "flex" : "hidden lg:flex"
          )}
        >
          {!selectedNote ? (
            <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#d3a548]/30 bg-[#1f1b14]">
                <StickyNote className="h-7 w-7 text-[#d3a548]" />
              </div>
              <div className="max-w-sm space-y-1.5">
                <h2 className="text-lg font-bold text-[#f1ede5]">
                  Bloco de Notas X-Flow
                </h2>
                <p className="text-xs leading-relaxed text-[#a9adae]">
                  Seleciona uma nota ou cria uma nova para apontar tarefas, medidas, lembretes de viaturas ou ideias.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => void handleCreateNote(false)}
                >
                  <SquarePen className="h-3.5 w-3.5" />
                  <span>Nova nota</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleCreateNote(true)}
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#d3a548]" />
                  <span>Nova checklist</span>
                </Button>
              </div>
            </div>
          ) : (
            <>
              {/* Barra superior de ações da nota */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-2.5 sm:px-6">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMobilePane("list")}
                    className="inline-flex cursor-pointer items-center gap-0.5 rounded px-1.5 py-1 text-xs font-semibold text-[#d3a548] hover:bg-white/[0.05] lg:hidden"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>Notas</span>
                  </button>
                  <span className="text-[11px] text-[#8a9092]">
                    {formatNoteTimestampPt(selectedNote.updatedAt)}
                  </span>
                  <span className="text-[11px] font-medium text-[#747a7c]">
                    {saveState === "saving"
                      ? "· A guardar…"
                      : saveState === "saved"
                        ? "· Guardado"
                        : saveState === "error"
                          ? "· Erro ao guardar"
                          : ""}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedNote.deletedAt ? (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void handleRestoreNote(selectedNote.id)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Restaurar</span>
                      </Button>
                      {confirmPermanentId === selectedNote.id ? (
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          onClick={() =>
                            void handleDeletePermanently(selectedNote.id)
                          }
                        >
                          <span>Confirmar eliminação</span>
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setConfirmPermanentId(selectedNote.id)}
                          className="border-[#f05a50]/40 text-[#f05a50] hover:bg-[#f05a50]/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Apagar para sempre</span>
                        </Button>
                      )}
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          void commitImmediatePatch(selectedNote.id, {
                            pinned: !selectedNote.pinned,
                          })
                        }
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                          selectedNote.pinned
                            ? "border-[#d3a548]/50 bg-[#1f1b14] text-[#f7d46d]"
                            : "border-white/[0.08] bg-[#15191a] text-[#a9adae] hover:text-[#f1ede5]"
                        )}
                        aria-pressed={selectedNote.pinned}
                        title={selectedNote.pinned ? "Desafixar" : "Afixar no topo"}
                      >
                        <Pin className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">
                          {selectedNote.pinned ? "Afixada" : "Afixar"}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void commitImmediatePatch(selectedNote.id, {
                            isShared: !selectedNote.isShared,
                          })
                        }
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                          selectedNote.isShared
                            ? "border-[#6e93b5]/50 bg-[#6e93b5]/15 text-[#9fc0dd]"
                            : "border-white/[0.08] bg-[#15191a] text-[#a9adae] hover:text-[#f1ede5]"
                        )}
                        title={
                          selectedNote.isShared
                            ? "Visível para toda a equipa"
                            : "Nota privada"
                        }
                      >
                        {selectedNote.isShared ? (
                          <Users className="h-3.5 w-3.5" />
                        ) : (
                          <Lock className="h-3.5 w-3.5" />
                        )}
                        <span className="hidden sm:inline">
                          {selectedNote.isShared ? "Equipa" : "Privada"}
                        </span>
                      </button>

                      <select
                        aria-label="Pasta da nota"
                        value={selectedNote.folderId ?? ""}
                        onChange={(e) =>
                          void commitImmediatePatch(selectedNote.id, {
                            folderId: e.target.value || null,
                          })
                        }
                        className="h-7 cursor-pointer rounded-md border border-white/[0.08] bg-[#15191a] px-2 text-xs text-[#f1ede5] focus:border-[#d3a548]"
                      >
                        <option value="">Sem pasta</option>
                        {folders.map((folder) => (
                          <option key={folder.id} value={folder.id}>
                            {folder.name}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={handleCopyNote}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-white/[0.08] bg-[#15191a] px-2.5 py-1 text-xs text-[#a9adae] hover:text-[#f1ede5]"
                        title="Copiar conteúdo"
                      >
                        {copiedNote ? (
                          <Check className="h-3.5 w-3.5 text-[#68a46b]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span className="hidden sm:inline">
                          {copiedNote ? "Copiado" : "Copiar"}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleMoveToTrash(selectedNote)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-white/[0.08] bg-[#15191a] px-2 py-1 text-xs text-[#a9adae] hover:border-[#f05a50]/40 hover:text-[#f05a50]"
                        aria-label="Apagar nota"
                        title="Mover para Apagadas"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Corpo estilo Notas do iPhone (fluxo contínuo + bolinhas na ordem exata + barra flutuante) */}
              <div className="relative flex min-h-0 flex-1 flex-col bg-[#080a0b]">
                <div
                  className="min-h-0 flex-1 overflow-y-auto px-5 pt-5 pb-24 sm:px-9 sm:pt-7"
                  onClick={(e) => {
                    if (e.target === e.currentTarget) {
                      focusLine(Math.max(0, parsedLines.length - 1));
                    }
                  }}
                >
                  <div className="mx-auto flex max-w-3xl flex-col gap-1.5">
                    <input
                      ref={titleInputRef}
                      type="text"
                      readOnly={Boolean(selectedNote.deletedAt)}
                      value={selectedNote.title}
                      onChange={(e) =>
                        updateLocalNoteAndSaveText(selectedNote.id, {
                          title: e.target.value,
                        })
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === "ArrowDown") {
                          e.preventDefault();
                          focusLine(0, 0);
                        } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
                          e.preventDefault();
                          void flushPendingSave();
                        }
                      }}
                      placeholder="Título da nota"
                      aria-label="Título da nota"
                      className="mb-2 w-full bg-transparent text-2xl font-bold tracking-tight text-[#f1ede5] placeholder-[#4f5557] focus:outline-none sm:text-[28px]"
                    />

                    {(selectedNote.vehicleLabel ||
                      selectedNote.customerName ||
                      checklistStats.total > 0) && (
                      <div className="mb-3 flex flex-wrap items-center gap-1.5 text-[11px]">
                        {checklistStats.total > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#d3a548]/30 bg-[#1f1b14] px-2.5 py-0.5 font-medium text-[#f7d46d]">
                            <CheckCircle2 className="h-3 w-3" />
                            <span>
                              {checklistStats.done}/{checklistStats.total} tarefas
                            </span>
                          </span>
                        )}
                        {selectedNote.vehicleLabel && (
                          <span className="rounded-full border border-[#6e93b5]/30 bg-[#6e93b5]/10 px-2.5 py-0.5 text-[#9fc0dd]">
                            {selectedNote.vehicleLabel}
                          </span>
                        )}
                        {selectedNote.customerName && (
                          <span className="rounded-full border border-white/[0.1] bg-white/[0.04] px-2.5 py-0.5 text-[#a9adae]">
                            {selectedNote.customerName}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Linhas editáveis na ordem exata (texto + checklists intercaladas como no iPhone) */}
                    <div
                      role="region"
                      aria-label="Conteúdo da nota"
                      className="flex flex-col gap-0.5"
                    >
                      {parsedLines.map((line, idx) => {
                        const isChecklist = line.kind === "checklist";
                        const isBullet = line.kind === "bullet";
                        const isQuote = line.kind === "quote";
                        const isHeading = line.kind === "heading";
                        const isSubheading = line.kind === "subheading";
                        const isReadOnly = Boolean(selectedNote.deletedAt);

                        return (
                          <div
                            key={idx}
                            className={cn(
                              "flex min-h-[28px] items-center gap-3 rounded-md px-0.5",
                              isQuote && "border-l-2 border-[#d3a548]/60 pl-3"
                            )}
                          >
                            {isChecklist && (
                              <button
                                type="button"
                                disabled={isReadOnly}
                                onClick={() => {
                                  const next = parsedLines.map((item, lineIdx) =>
                                    lineIdx === idx
                                      ? { ...item, checked: !item.checked }
                                      : item
                                  );
                                  commitParsedLines(next);
                                }}
                                aria-label={
                                  line.checked
                                    ? `Desmarcar ${line.text || "tarefa"}`
                                    : `Concluir ${line.text || "tarefa"}`
                                }
                                className={cn(
                                  "flex h-[22px] w-[22px] shrink-0 cursor-pointer items-center justify-center rounded-full border-[1.75px] transition-colors disabled:cursor-not-allowed",
                                  line.checked
                                    ? "border-[#e5af25] bg-[#e5af25] text-[#050606]"
                                    : "border-[#5d6365] bg-transparent hover:border-[#e5af25]"
                                )}
                              >
                                {line.checked && (
                                  <Check className="h-3.5 w-3.5 stroke-[3]" />
                                )}
                              </button>
                            )}

                            {isBullet && (
                              <span
                                aria-hidden="true"
                                className="w-4 shrink-0 text-center text-base font-bold text-[#d3a548]"
                              >
                                •
                              </span>
                            )}

                            <input
                              ref={(el) => {
                                if (el) lineInputRefs.current.set(idx, el);
                                else lineInputRefs.current.delete(idx);
                              }}
                              type="text"
                              readOnly={isReadOnly}
                              value={line.text}
                              onFocus={() => setFocusedLineIdx(idx)}
                              onChange={(e) => {
                                const next = parsedLines.map((item, lineIdx) =>
                                  lineIdx === idx
                                    ? { ...item, text: e.target.value }
                                    : item
                                );
                                commitParsedLines(next);
                              }}
                              onPaste={(e) => {
                                if (isReadOnly) return;
                                const pasted = e.clipboardData.getData("text");
                                if (!pasted.includes("\n")) return;
                                e.preventDefault();
                                const start = e.currentTarget.selectionStart ?? line.text.length;
                                const end = e.currentTarget.selectionEnd ?? line.text.length;
                                const res = pasteLinesAt(
                                  parsedLines,
                                  idx,
                                  start,
                                  end,
                                  pasted
                                );
                                if (res) {
                                  commitParsedLines(res.lines);
                                  focusLine(res.focusIndex, res.focusOffset);
                                }
                              }}
                              onKeyDown={(e) => {
                                if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
                                  e.preventDefault();
                                  void flushPendingSave();
                                  return;
                                }
                                if (isReadOnly) return;

                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  const cursor = e.currentTarget.selectionStart ?? line.text.length;
                                  const split = splitBodyLineAt(parsedLines, idx, cursor);
                                  commitParsedLines(split.lines);
                                  focusLine(split.focusIndex, split.focusOffset);
                                  return;
                                }

                                if (
                                  e.key === "Backspace" &&
                                  e.currentTarget.selectionStart === 0 &&
                                  e.currentTarget.selectionEnd === 0
                                ) {
                                  const merged = backspaceBodyLineStart(parsedLines, idx);
                                  if (merged) {
                                    e.preventDefault();
                                    commitParsedLines(merged.lines);
                                    focusLine(merged.focusIndex, merged.focusOffset);
                                  }
                                  return;
                                }

                                if (e.key === "ArrowUp") {
                                  e.preventDefault();
                                  if (idx === 0) {
                                    titleInputRef.current?.focus();
                                  } else {
                                    const pos = e.currentTarget.selectionStart ?? 0;
                                    focusLine(idx - 1, pos);
                                  }
                                  return;
                                }

                                if (e.key === "ArrowDown" && idx < parsedLines.length - 1) {
                                  e.preventDefault();
                                  const pos = e.currentTarget.selectionStart ?? 0;
                                  focusLine(idx + 1, pos);
                                }
                              }}
                              placeholder={
                                idx === 0 && parsedLines.length === 1 && !line.text
                                  ? "Escreve aqui… ou toca no botão de checklist em baixo"
                                  : ""
                              }
                              aria-label={
                                isChecklist
                                  ? `Tarefa ${idx + 1}`
                                  : `Linha ${idx + 1}`
                              }
                              className={cn(
                                "min-w-0 flex-1 bg-transparent focus:outline-none",
                                isHeading
                                  ? "pt-2 pb-0.5 text-lg font-bold text-[#f1ede5]"
                                  : isSubheading
                                    ? "pt-1.5 text-base font-semibold text-[#f1ede5]"
                                    : isQuote
                                      ? "text-[15px] italic text-[#b5b9ba]"
                                      : isChecklist && line.checked
                                        ? "text-[15px] leading-relaxed text-[#c9c5bc]"
                                        : "text-[15px] leading-relaxed text-[#f1ede5] placeholder-[#4f5557]"
                              )}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Barra flutuante estilo Notas do iPhone */}
                {!selectedNote.deletedAt && (
                  <div className="pointer-events-none absolute right-0 bottom-4 left-0 flex items-center justify-between px-5 sm:px-8">
                    <div className="pointer-events-auto relative flex items-center gap-1 rounded-full border border-white/[0.12] bg-[#16191b]/95 px-2.5 py-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.65)] backdrop-blur-md">
                      <button
                        type="button"
                        onClick={() => applyEditorStyle("checklist")}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-[#f1ede5] transition-colors hover:bg-white/[0.08] hover:text-[#f7d46d]"
                        title="Checklist na linha atual"
                        aria-label="Checklist"
                      >
                        <CheckCircle2 className="h-4 w-4 text-[#e5af25]" />
                        <span className="hidden sm:inline">Checklist</span>
                      </button>

                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => {
                            setStyleMenuOpen((prev) => !prev);
                            setOfficeMenuOpen(false);
                          }}
                          className="cursor-pointer rounded-full px-3 py-1.5 text-xs font-bold text-[#f1ede5] transition-colors hover:bg-white/[0.08]"
                          aria-expanded={styleMenuOpen}
                          aria-label="Estilos de texto"
                        >
                          Aa
                        </button>
                        {styleMenuOpen && (
                          <div className="absolute bottom-11 left-0 z-20 flex w-48 flex-col gap-0.5 rounded-2xl border border-white/[0.12] bg-[#16191b] p-1.5 shadow-2xl">
                            <button
                              type="button"
                              onClick={() => applyEditorStyle("heading")}
                              className="cursor-pointer rounded-xl px-3 py-1.5 text-left text-sm font-bold text-[#f1ede5] hover:bg-[#d3a548]/15 hover:text-[#f7d46d]"
                            >
                              Título
                            </button>
                            <button
                              type="button"
                              onClick={() => applyEditorStyle("subheading")}
                              className="cursor-pointer rounded-xl px-3 py-1.5 text-left text-xs font-bold text-[#f1ede5] hover:bg-[#d3a548]/15 hover:text-[#f7d46d]"
                            >
                              Subtítulo
                            </button>
                            <button
                              type="button"
                              onClick={() => applyEditorStyle("plain")}
                              className="cursor-pointer rounded-xl px-3 py-1.5 text-left text-xs text-[#f1ede5] hover:bg-[#d3a548]/15 hover:text-[#f7d46d]"
                            >
                              Corpo
                            </button>
                            <button
                              type="button"
                              onClick={() => applyEditorStyle("bullet")}
                              className="cursor-pointer rounded-xl px-3 py-1.5 text-left text-xs text-[#f1ede5] hover:bg-[#d3a548]/15 hover:text-[#f7d46d]"
                            >
                              • Lista com pontos
                            </button>
                            <button
                              type="button"
                              onClick={() => applyEditorStyle("quote")}
                              className="cursor-pointer rounded-xl px-3 py-1.5 text-left text-xs italic text-[#a9adae] hover:bg-[#d3a548]/15 hover:text-[#f7d46d]"
                            >
                              | Citação
                            </button>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={insertCurrentTimestamp}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1.5 text-xs text-[#a9adae] transition-colors hover:bg-white/[0.08] hover:text-[#f1ede5]"
                        title="Inserir data e hora atual"
                        aria-label="Inserir hora"
                      >
                        <Clock className="h-4 w-4" />
                      </button>

                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => {
                            setOfficeMenuOpen((prev) => !prev);
                            setStyleMenuOpen(false);
                          }}
                          className={cn(
                            "inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1.5 text-xs transition-colors hover:bg-white/[0.08]",
                            selectedNote.vehicleId || selectedNote.customerId
                              ? "text-[#9fc0dd]"
                              : "text-[#a9adae] hover:text-[#f1ede5]"
                          )}
                          title="Associar a Viatura ou Cliente (opcional)"
                          aria-expanded={officeMenuOpen}
                        >
                          <Plus className="h-4 w-4" />
                          <span className="hidden sm:inline">Viatura / Cliente</span>
                        </button>
                        {officeMenuOpen && (
                          <div className="absolute right-0 bottom-11 z-20 flex w-64 flex-col gap-2.5 rounded-2xl border border-white/[0.12] bg-[#16191b] p-3 shadow-2xl">
                            <span className="text-[11px] font-bold text-[#f1ede5]">
                              Associar à oficina (opcional)
                            </span>
                            <select
                              aria-label="Viatura associada (opcional)"
                              value={selectedNote.vehicleId ?? ""}
                              onChange={(e) => {
                                const vehId = e.target.value || null;
                                const ownerId =
                                  vehicles.find((v) => v.id === vehId)?.customerId ??
                                  selectedNote.customerId ??
                                  null;
                                void commitImmediatePatch(selectedNote.id, {
                                  vehicleId: vehId,
                                  customerId: vehId
                                    ? ownerId
                                    : selectedNote.customerId ?? null,
                                });
                              }}
                              className="h-8 w-full cursor-pointer rounded-lg border border-white/[0.08] bg-[#101314] px-2 text-xs text-[#f1ede5] focus:border-[#d3a548]"
                            >
                              <option value="">Sem viatura</option>
                              {vehicles.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.label}
                                </option>
                              ))}
                            </select>

                            <select
                              aria-label="Cliente associado (opcional)"
                              value={selectedNote.customerId ?? ""}
                              onChange={(e) =>
                                void commitImmediatePatch(selectedNote.id, {
                                  customerId: e.target.value || null,
                                })
                              }
                              className="h-8 w-full cursor-pointer rounded-lg border border-white/[0.08] bg-[#101314] px-2 text-xs text-[#f1ede5] focus:border-[#d3a548]"
                            >
                              <option value="">Sem cliente</option>
                              {customers.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleCreateNote(false)}
                      disabled={creatingNote}
                      aria-label="Nova nota rápida"
                      title="Nova nota"
                      className="pointer-events-auto flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-white/[0.14] bg-[#16191b]/95 text-[#e5af25] shadow-[0_12px_32px_rgba(0,0,0,0.65)] backdrop-blur-md transition-transform hover:scale-105 hover:border-[#e5af25]/60"
                    >
                      <SquarePen className="h-5 w-5" />
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
