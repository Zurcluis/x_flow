import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  appendChecklistItem,
  applyLineStyleToBody,
  backspaceBodyLineStart,
  countChecklistProgress,
  extractChecklistItems,
  extractNotePreview,
  groupNotesByAppleSections,
  handleNoteBodyEnterKey,
  parseBodyLines,
  pasteLinesAt,
  serializeBodyLines,
  splitBodyLineAt,
  toggleChecklistLine,
} from "@/domains/notes/helpers";
import type { NoteFolder, NoteItem } from "@/domains/notes/types";
import { NotesWorkspace } from "@/components/xflow/notes/NotesWorkspace";

const mockCreateNoteAction = vi.fn();
const mockUpdateNoteAction = vi.fn();
const mockMoveNoteToTrashAction = vi.fn();
const mockRestoreNoteFromTrashAction = vi.fn();
const mockDeleteNotePermanentlyAction = vi.fn();
const mockEmptyNotesTrashAction = vi.fn();
const mockCreateNoteFolderAction = vi.fn();
const mockRenameNoteFolderAction = vi.fn();
const mockDeleteNoteFolderAction = vi.fn();

vi.mock("@/app/actions/notes", () => ({
  createNoteAction: (...args: unknown[]) => mockCreateNoteAction(...args),
  updateNoteAction: (...args: unknown[]) => mockUpdateNoteAction(...args),
  moveNoteToTrashAction: (...args: unknown[]) => mockMoveNoteToTrashAction(...args),
  restoreNoteFromTrashAction: (...args: unknown[]) =>
    mockRestoreNoteFromTrashAction(...args),
  deleteNotePermanentlyAction: (...args: unknown[]) =>
    mockDeleteNotePermanentlyAction(...args),
  emptyNotesTrashAction: (...args: unknown[]) => mockEmptyNotesTrashAction(...args),
  createNoteFolderAction: (...args: unknown[]) => mockCreateNoteFolderAction(...args),
  renameNoteFolderAction: (...args: unknown[]) => mockRenameNoteFolderAction(...args),
  deleteNoteFolderAction: (...args: unknown[]) => mockDeleteNoteFolderAction(...args),
}));

const ORG_ID = "9f0ee81e-33c1-47a6-ac6c-670b64c41fc2";
const USER_ID = "11111111-1111-4111-8111-111111111111";

const SAMPLE_FOLDERS: NoteFolder[] = [
  {
    id: "22222222-2222-4222-8222-222222222222",
    organizationId: ORG_ID,
    profileId: USER_ID,
    name: "Fornecedores & Encomendas",
    sortOrder: 0,
    createdAt: "2026-12-04T09:00:00.000Z",
    updatedAt: "2026-12-04T09:00:00.000Z",
  },
];

const NOW_ISO = new Date().toISOString();

const SAMPLE_NOTES: NoteItem[] = [
  {
    id: "33333333-3333-4333-8333-333333333333",
    organizationId: ORG_ID,
    profileId: USER_ID,
    folderId: SAMPLE_FOLDERS[0].id,
    folderName: SAMPLE_FOLDERS[0].name,
    title: "Encomenda PPF Dezembro",
    body: "- [ ] Pedir rolo XPEL Ultimate Plus\n- [x] Confirmar stock lâminas\nNota extra sobre entrega",
    pinned: true,
    pinnedAt: NOW_ISO,
    isShared: false,
    vehicleId: null,
    vehicleLabel: null,
    customerId: null,
    customerName: null,
    deletedAt: null,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: "44444444-4444-4444-8444-444444444444",
    organizationId: ORG_ID,
    profileId: USER_ID,
    folderId: null,
    folderName: null,
    title: "Ligar ao Tiago (Porsche 911)",
    body: "Confirmar hora de entrega sexta-feira às 17h.",
    pinned: false,
    pinnedAt: null,
    isShared: true,
    vehicleId: null,
    vehicleLabel: "Porsche 911 GT3 (AA-11-BB)",
    customerId: null,
    customerName: "Tiago Silva",
    deletedAt: null,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
];

describe("Apple Notes domain helpers", () => {
  it("parses, toggles, and appends checklist items cleanly", () => {
    const body = "- [ ] Comprar fita 3M\n- [x] Limpar baia\nTexto solto";
    expect(extractChecklistItems(body)).toEqual([
      { lineIndex: 0, checked: false, text: "Comprar fita 3M" },
      { lineIndex: 1, checked: true, text: "Limpar baia" },
    ]);
    expect(countChecklistProgress(body)).toEqual({
      total: 2,
      done: 1,
      pending: 1,
    });

    const toggled = toggleChecklistLine(body, 0);
    expect(toggled).toContain("- [x] Comprar fita 3M");

    const appended = appendChecklistItem(body, "Fazer orçamento");
    expect(appended).toBe(`${body}\n- [ ] Fazer orçamento`);
  });

  it("handles iPhone-style list/checklist Enter continuation and exit on empty item", () => {
    const line = "- [ ] Item um";
    const cont = handleNoteBodyEnterKey(line, line.length, line.length);
    expect(cont).toEqual({
      body: "- [ ] Item um\n- [ ] ",
      nextCursor: "- [ ] Item um\n- [ ] ".length,
    });

    const emptyChecklist = "- [ ] ";
    const exit = handleNoteBodyEnterKey(
      emptyChecklist,
      emptyChecklist.length,
      emptyChecklist.length
    );
    expect(exit).toEqual({ body: "", nextCursor: 0 });

    const numbered = "2. Segundo passo";
    expect(handleNoteBodyEnterKey(numbered, numbered.length, numbered.length)).toEqual({
      body: "2. Segundo passo\n3. ",
      nextCursor: "2. Segundo passo\n3. ".length,
    });
  });

  it("applies line styles and extracts clean Apple Notes preview snippets", () => {
    const styled = applyLineStyleToBody("Texto inicial", 5, "checklist");
    expect(styled.body).toBe("- [ ] Texto inicial");

    expect(
      extractNotePreview({
        title: "",
        body: "## Medição capô\n- [ ] Confirmar medida",
      })
    ).toEqual({
      displayTitle: "Medição capô",
      snippet: "○ Confirmar medida",
    });
  });

  it("groups notes into Afixadas, Hoje, Ontem, Últimos 7 dias and Mais antigas", () => {
    const ref = new Date("2026-12-04T12:00:00.000Z");
    const groups = groupNotesByAppleSections(
      [
        { ...SAMPLE_NOTES[0], pinned: true, updatedAt: "2026-10-01T10:00:00.000Z" },
        { ...SAMPLE_NOTES[1], pinned: false, updatedAt: "2026-12-04T11:00:00.000Z" },
        {
          ...SAMPLE_NOTES[1],
          id: "55555555-5555-4555-8555-555555555555",
          pinned: false,
          updatedAt: "2026-12-03T15:00:00.000Z",
        },
        {
          ...SAMPLE_NOTES[1],
          id: "66666666-6666-4666-8666-666666666666",
          pinned: false,
          updatedAt: "2026-09-10T15:00:00.000Z",
        },
      ],
      ref
    );

    expect(groups.map((g) => g.key)).toEqual([
      "pinned",
      "today",
      "yesterday",
      "older",
    ]);
  });

  it("parses, splits, backspaces, and pastes interleaved text + checklist lines like iPhone Notes", () => {
    const raw = "Jorge\n- [ ] Orçamento\n\nJoel\n- [x] Carrinha";
    const parsed = parseBodyLines(raw);
    expect(parsed).toEqual([
      { kind: "plain", text: "Jorge" },
      { kind: "checklist", checked: false, text: "Orçamento" },
      { kind: "plain", text: "" },
      { kind: "plain", text: "Joel" },
      { kind: "checklist", checked: true, text: "Carrinha" },
    ]);
    expect(serializeBodyLines(parsed)).toBe(raw);

    const split = splitBodyLineAt(parsed, 1, 9);
    expect(split.lines[2]).toEqual({ kind: "checklist", checked: false, text: "" });
    expect(split.focusIndex).toBe(2);

    // Enter em bolinha vazia converte de volta para linha normal
    const exitList = splitBodyLineAt(split.lines, 2, 0);
    expect(exitList.lines[2]).toEqual({ kind: "plain", text: "" });

    // Backspace no início de uma bolinha remove a bolinha mantendo o texto
    const removedCircle = backspaceBodyLineStart(parsed, 1);
    expect(removedCircle?.lines[1]).toEqual({ kind: "plain", text: "Orçamento" });

    // Colar várias linhas mantém formatação
    const pasted = pasteLinesAt([{ kind: "plain", text: "" }], 0, 0, 0, "Grupo A\n- [ ] Tarefa A");
    expect(pasted?.lines).toEqual([
      { kind: "plain", text: "Grupo A" },
      { kind: "checklist", checked: false, text: "Tarefa A" },
    ]);
  });
});

describe("NotesWorkspace UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdateNoteAction.mockImplementation(async (id: string, patch: Record<string, unknown>) => ({
      ok: true,
      note: { ...SAMPLE_NOTES[0], id, ...patch, updatedAt: new Date().toISOString() },
    }));
    mockCreateNoteAction.mockResolvedValue({
      ok: true,
      note: {
        ...SAMPLE_NOTES[0],
        id: "77777777-7777-4777-8777-777777777777",
        title: "",
        body: "",
        pinned: false,
      },
    });
    mockMoveNoteToTrashAction.mockResolvedValue({
      ok: true,
      note: { ...SAMPLE_NOTES[0], pinned: false, deletedAt: new Date().toISOString() },
    });
  });

  it("renders folders, grouped notes, interactive checklist, search, gallery mode, and note creation", async () => {
    render(
      <NotesWorkspace
        initialFolders={SAMPLE_FOLDERS}
        initialNotes={SAMPLE_NOTES}
        vehicles={[
          {
            id: "88888888-8888-4888-8888-888888888888",
            label: "Porsche 911 GT3 (AA-11-BB)",
            customerId: "99999999-9999-4999-8999-999999999999",
          },
        ]}
        customers={[
          {
            id: "99999999-9999-4999-8999-999999999999",
            name: "Tiago Silva",
          },
        ]}
        currentUserId={USER_ID}
      />
    );

    expect(screen.getByRole("heading", { name: "Todas as Notas" })).toBeInTheDocument();
    expect(screen.getAllByText("Fornecedores & Encomendas").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Encomenda PPF Dezembro")).toBeInTheDocument();
    expect(screen.getByText("Ligar ao Tiago (Porsche 911)")).toBeInTheDocument();

    // Concluir tarefa inline estilo iPhone na sua posição exata
    fireEvent.click(
      screen.getByRole("button", { name: /Concluir Pedir rolo XPEL Ultimate Plus/i })
    );
    expect(screen.getByText(/2\/2 tarefas/i)).toBeInTheDocument();

    // Testar Enter numa linha de checklist cria outra bolinha de checklist abaixo
    const taskInput = screen.getByDisplayValue("Pedir rolo XPEL Ultimate Plus");
    fireEvent.keyDown(taskInput, { key: "Enter" });
    expect(screen.getByText(/2\/3 tarefas/i)).toBeInTheDocument();

    // Pesquisa filtra notas
    const searchInput = screen.getByLabelText("Pesquisar notas");
    fireEvent.change(searchInput, { target: { value: "Porsche" } });
    expect(screen.queryByText("Encomenda PPF Dezembro")).not.toBeInTheDocument();
    expect(screen.getByText("Ligar ao Tiago (Porsche 911)")).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "" } });

    // Alternar vista galeria
    fireEvent.click(screen.getByRole("button", { name: /Mudar para vista galeria/i }));
    expect(screen.getByRole("button", { name: /Mudar para vista lista/i })).toBeInTheDocument();

    // Criar nova nota
    fireEvent.click(screen.getByRole("button", { name: "Nova nota" }));
    await waitFor(() => {
      expect(mockCreateNoteAction).toHaveBeenCalledTimes(1);
    });
  });

  it("never overwrites newer keystrokes when a slow autosave response resolves", async () => {
    const deferred: { resolve?: (value: unknown) => void } = {};
    mockUpdateNoteAction.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          deferred.resolve = resolve;
        })
    );

    render(
      <NotesWorkspace
        initialFolders={SAMPLE_FOLDERS}
        initialNotes={[
          {
            ...SAMPLE_NOTES[1],
            title: "Teste rápido",
            body: "Olá",
          },
        ]}
        vehicles={[]}
        customers={[]}
        currentUserId={USER_ID}
      />
    );

    const lineInput = screen.getByDisplayValue("Olá");
    fireEvent.change(lineInput, { target: { value: "Olá" } });
    // Disparar Ctrl+S para iniciar save in-flight com texto antigo
    fireEvent.keyDown(lineInput, { key: "s", ctrlKey: true });

    // Enquanto o save antigo ainda está em voo, o utilizador continua a digitar
    fireEvent.change(lineInput, { target: { value: "Olá mundo completo" } });
    expect(screen.getByDisplayValue("Olá mundo completo")).toBeInTheDocument();

    // Resolver a resposta antiga com texto desatualizado
    deferred.resolve?.({
      ok: true,
      note: {
        ...SAMPLE_NOTES[1],
        title: "Teste rápido",
        body: "Olá",
        updatedAt: new Date().toISOString(),
      },
    });

    await waitFor(() => {
      expect(mockUpdateNoteAction).toHaveBeenCalled();
    });

    // O texto mais recente digitado pelo utilizador mantém-se intacto
    expect(screen.getByDisplayValue("Olá mundo completo")).toBeInTheDocument();
  });
});
