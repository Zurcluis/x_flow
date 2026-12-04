import {
  WORKSHOP_TIME_ZONE,
  addCivilDays,
  civilDateFromKey,
  civilDateKey,
  todayWorkshopDateKey,
  workshopDateKey,
} from "@/domains/calendar/datetime";
import type {
  NoteChecklistLine,
  NoteItem,
  NoteTimeGroupKey,
} from "./types";

const CHECKBOX_LINE_RE = /^- \[([ xX])\] (.*)$/;
const BULLET_LINE_RE = /^(?:- |• )(.*)$/;
const NUMBERED_LINE_RE = /^(\d+)\. (.*)$/;

export function extractChecklistItems(body: string): NoteChecklistLine[] {
  if (!body) return [];
  const lines = body.split(/\r?\n/);
  const items: NoteChecklistLine[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const match = CHECKBOX_LINE_RE.exec(lines[i]);
    if (match) {
      items.push({
        lineIndex: i,
        checked: match[1].toLowerCase() === "x",
        text: match[2],
      });
    }
  }
  return items;
}

export function countChecklistProgress(body: string): {
  total: number;
  done: number;
  pending: number;
} {
  const items = extractChecklistItems(body);
  const done = items.filter((item) => item.checked).length;
  return {
    total: items.length,
    done,
    pending: items.length - done,
  };
}

export function toggleChecklistLine(body: string, lineIndex: number): string {
  const lines = body.split(/\r?\n/);
  if (lineIndex < 0 || lineIndex >= lines.length) return body;
  const match = CHECKBOX_LINE_RE.exec(lines[lineIndex]);
  if (!match) return body;
  const nextMark = match[1].toLowerCase() === "x" ? " " : "x";
  lines[lineIndex] = `- [${nextMark}] ${match[2]}`;
  return lines.join("\n");
}

export function updateChecklistLineText(
  body: string,
  lineIndex: number,
  nextText: string
): string {
  const lines = body.split(/\r?\n/);
  if (lineIndex < 0 || lineIndex >= lines.length) return body;
  const match = CHECKBOX_LINE_RE.exec(lines[lineIndex]);
  if (!match) return body;
  const cleanText = nextText.replace(/\r?\n/g, " ");
  lines[lineIndex] = `- [${match[1]}] ${cleanText}`;
  return lines.join("\n");
}

export function removeChecklistLine(body: string, lineIndex: number): string {
  const lines = body.split(/\r?\n/);
  if (lineIndex < 0 || lineIndex >= lines.length) return body;
  lines.splice(lineIndex, 1);
  return lines.join("\n");
}

export function appendChecklistItem(body: string, text: string): string {
  const clean = text.replace(/\r?\n/g, " ").trim();
  if (!clean) return body;
  const line = `- [ ] ${clean}`;
  if (!body.trim()) return line;
  return `${body.replace(/\n+$/, "")}\n${line}`;
}

/**
 * Continuação automática de checklists e listas estilo Apple Notes ao premir Enter.
 */
export function handleNoteBodyEnterKey(
  body: string,
  selectionStart: number,
  selectionEnd: number
): { body: string; nextCursor: number } | null {
  if (selectionStart !== selectionEnd) return null;
  const before = body.slice(0, selectionStart);
  const after = body.slice(selectionEnd);
  const lineStartIdx = before.lastIndexOf("\n") + 1;
  const currentLine = before.slice(lineStartIdx);

  const checkMatch = CHECKBOX_LINE_RE.exec(currentLine);
  if (checkMatch) {
    if (!checkMatch[2].trim() && !after.startsWith("\n") && after.length === 0) {
      const nextBody = body.slice(0, lineStartIdx) + after;
      return { body: nextBody, nextCursor: lineStartIdx };
    }
    if (!checkMatch[2].trim()) {
      const nextBody = body.slice(0, lineStartIdx) + after;
      return { body: nextBody, nextCursor: lineStartIdx };
    }
    const insertion = "\n- [ ] ";
    return {
      body: before + insertion + after,
      nextCursor: selectionStart + insertion.length,
    };
  }

  const bulletMatch = BULLET_LINE_RE.exec(currentLine);
  if (bulletMatch) {
    if (!bulletMatch[1].trim()) {
      const nextBody = body.slice(0, lineStartIdx) + after;
      return { body: nextBody, nextCursor: lineStartIdx };
    }
    const insertion = "\n- ";
    return {
      body: before + insertion + after,
      nextCursor: selectionStart + insertion.length,
    };
  }

  const numMatch = NUMBERED_LINE_RE.exec(currentLine);
  if (numMatch) {
    if (!numMatch[2].trim()) {
      const nextBody = body.slice(0, lineStartIdx) + after;
      return { body: nextBody, nextCursor: lineStartIdx };
    }
    const nextNumber = Number(numMatch[1]) + 1;
    const insertion = `\n${nextNumber}. `;
    return {
      body: before + insertion + after,
      nextCursor: selectionStart + insertion.length,
    };
  }

  return null;
}

export function applyLineStyleToBody(
  body: string,
  selectionStart: number,
  style: "heading" | "subheading" | "bullet" | "numbered" | "checklist" | "quote" | "plain"
): { body: string; nextCursor: number } {
  const safeStart = Math.max(0, Math.min(selectionStart, body.length));
  const lineStart = body.lastIndexOf("\n", safeStart - 1) + 1;
  const rawLineEnd = body.indexOf("\n", safeStart);
  const lineEnd = rawLineEnd === -1 ? body.length : rawLineEnd;
  const rawLine = body.slice(lineStart, lineEnd);

  const stripped = rawLine
    .replace(/^- \[[ xX]\] /, "")
    .replace(/^#{1,3} /, "")
    .replace(/^(?:- |• )/, "")
    .replace(/^\d+\. /, "")
    .replace(/^> /, "");

  const prefixMap: Record<typeof style, string> = {
    heading: "## ",
    subheading: "### ",
    bullet: "- ",
    numbered: "1. ",
    checklist: "- [ ] ",
    quote: "> ",
    plain: "",
  };

  const prefix = prefixMap[style];
  const replaced = `${prefix}${stripped}`;
  const nextBody = body.slice(0, lineStart) + replaced + body.slice(lineEnd);
  return {
    body: nextBody,
    nextCursor: lineStart + replaced.length,
  };
}

function cleanSnippetLine(line: string): string {
  return line
    .replace(/^- \[x\] /i, "✓ ")
    .replace(/^- \[ \] /, "○ ")
    .replace(/^#{1,3} /, "")
    .replace(/^> /, "")
    .trim();
}

export function extractNotePreview(
  note: Pick<NoteItem, "title" | "body">
): { displayTitle: string; snippet: string } {
  const cleanTitle = note.title.trim();
  const lines = note.body
    .split(/\r?\n/)
    .map(cleanSnippetLine)
    .filter((line) => line.length > 0);

  if (cleanTitle) {
    return {
      displayTitle: cleanTitle,
      snippet: lines[0] ?? "Sem texto adicional",
    };
  }
  if (lines.length > 0) {
    return {
      displayTitle: lines[0],
      snippet: lines[1] ?? "Sem texto adicional",
    };
  }
  return {
    displayTitle: "Nova nota",
    snippet: "Sem texto adicional",
  };
}

export function formatShortNoteDatePt(iso: string, referenceDate?: Date): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "";
  const ref = referenceDate ?? new Date();
  const todayKey = workshopDateKey(ref);
  const yesterdayKey = civilDateKey(addCivilDays(civilDateFromKey(todayKey), -1));
  const sevenDaysAgoKey = civilDateKey(addCivilDays(civilDateFromKey(todayKey), -7));
  const noteKey = workshopDateKey(parsed);

  if (noteKey === todayKey) {
    return new Intl.DateTimeFormat("pt-PT", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: WORKSHOP_TIME_ZONE,
    }).format(parsed);
  }
  if (noteKey === yesterdayKey) {
    return "Ontem";
  }
  if (noteKey > sevenDaysAgoKey) {
    return new Intl.DateTimeFormat("pt-PT", {
      weekday: "long",
      timeZone: WORKSHOP_TIME_ZONE,
    }).format(parsed);
  }
  return new Intl.DateTimeFormat("pt-PT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: WORKSHOP_TIME_ZONE,
  }).format(parsed);
}

export function formatNoteTimestampPt(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "";
  const datePart = new Intl.DateTimeFormat("pt-PT", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: WORKSHOP_TIME_ZONE,
  }).format(parsed);
  const timePart = new Intl.DateTimeFormat("pt-PT", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: WORKSHOP_TIME_ZONE,
  }).format(parsed);
  return `${datePart} às ${timePart}`;
}

export function groupNotesByAppleSections(
  notes: NoteItem[],
  referenceDate?: Date
): Array<{ key: NoteTimeGroupKey; label: string; items: NoteItem[] }> {
  const todayKey = referenceDate
    ? workshopDateKey(referenceDate)
    : todayWorkshopDateKey();
  const yesterdayKey = civilDateKey(addCivilDays(civilDateFromKey(todayKey), -1));
  const last7Key = civilDateKey(addCivilDays(civilDateFromKey(todayKey), -7));
  const last30Key = civilDateKey(addCivilDays(civilDateFromKey(todayKey), -30));

  const buckets: Record<NoteTimeGroupKey, NoteItem[]> = {
    pinned: [],
    today: [],
    yesterday: [],
    last7days: [],
    last30days: [],
    older: [],
  };

  for (const note of notes) {
    if (note.pinned && !note.deletedAt) {
      buckets.pinned.push(note);
      continue;
    }
    const parsed = new Date(note.updatedAt);
    const key = Number.isNaN(parsed.getTime()) ? todayKey : workshopDateKey(parsed);
    if (key >= todayKey) buckets.today.push(note);
    else if (key === yesterdayKey) buckets.yesterday.push(note);
    else if (key >= last7Key) buckets.last7days.push(note);
    else if (key >= last30Key) buckets.last30days.push(note);
    else buckets.older.push(note);
  }

  const ordered: Array<{ key: NoteTimeGroupKey; label: string }> = [
    { key: "pinned", label: "Afixadas" },
    { key: "today", label: "Hoje" },
    { key: "yesterday", label: "Ontem" },
    { key: "last7days", label: "Últimos 7 dias" },
    { key: "last30days", label: "Últimos 30 dias" },
    { key: "older", label: "Mais antigas" },
  ];

  return ordered
    .filter((group) => buckets[group.key].length > 0)
    .map((group) => ({
      ...group,
      items: buckets[group.key],
    }));
}

export type ParsedLineKind =
  | "checklist"
  | "bullet"
  | "heading"
  | "subheading"
  | "quote"
  | "plain";

export interface ParsedBodyLine {
  kind: ParsedLineKind;
  checked?: boolean;
  text: string;
}

export function parseBodyLine(raw: string): ParsedBodyLine {
  const check = /^- \[([ xX])\] (.*)$/.exec(raw);
  if (check) {
    return { kind: "checklist", checked: check[1].toLowerCase() === "x", text: check[2] };
  }
  if (raw.startsWith("### ")) {
    return { kind: "subheading", text: raw.slice(4) };
  }
  if (raw.startsWith("## ") || raw.startsWith("# ")) {
    return { kind: "heading", text: raw.replace(/^#{1,2} /, "") };
  }
  const bullet = /^(?:- |• )(.*)$/.exec(raw);
  if (bullet) {
    return { kind: "bullet", text: bullet[1] };
  }
  if (raw.startsWith("> ")) {
    return { kind: "quote", text: raw.slice(2) };
  }
  return { kind: "plain", text: raw };
}

export function parseBodyLines(body: string): ParsedBodyLine[] {
  if (!body) return [{ kind: "plain", text: "" }];
  return body.split(/\r?\n/).map(parseBodyLine);
}

export function serializeBodyLines(lines: ParsedBodyLine[]): string {
  if (lines.length === 0) return "";
  return lines
    .map((line) => {
      switch (line.kind) {
        case "checklist":
          return `- [${line.checked ? "x" : " "}] ${line.text}`;
        case "heading":
          return `## ${line.text}`;
        case "subheading":
          return `### ${line.text}`;
        case "bullet":
          return `- ${line.text}`;
        case "quote":
          return `> ${line.text}`;
        default:
          return line.text;
      }
    })
    .join("\n");
}

export function splitBodyLineAt(
  lines: ParsedBodyLine[],
  index: number,
  cursorOffset: number
): { lines: ParsedBodyLine[]; focusIndex: number; focusOffset: number } {
  const safeIdx = Math.max(0, Math.min(index, lines.length - 1));
  const current = lines[safeIdx];
  const offset = Math.max(0, Math.min(cursorOffset, current.text.length));
  const beforeText = current.text.slice(0, offset);
  const afterText = current.text.slice(offset);

  // Enter em bolinha/lista vazia sai do modo lista (igual ao Notas do iPhone)
  if (
    (current.kind === "checklist" || current.kind === "bullet") &&
    !current.text.trim()
  ) {
    const next = [...lines];
    next[safeIdx] = { kind: "plain", text: "" };
    return { lines: next, focusIndex: safeIdx, focusOffset: 0 };
  }

  const nextLineKind: ParsedLineKind =
    current.kind === "checklist" || current.kind === "bullet"
      ? current.kind
      : "plain";

  const next = [...lines];
  next[safeIdx] = { ...current, text: beforeText };
  next.splice(safeIdx + 1, 0, {
    kind: nextLineKind,
    checked: nextLineKind === "checklist" ? false : undefined,
    text: afterText,
  });

  return { lines: next, focusIndex: safeIdx + 1, focusOffset: 0 };
}

export function backspaceBodyLineStart(
  lines: ParsedBodyLine[],
  index: number
): { lines: ParsedBodyLine[]; focusIndex: number; focusOffset: number } | null {
  if (index < 0 || index >= lines.length) return null;
  const current = lines[index];

  if (current.kind !== "plain") {
    const next = [...lines];
    next[index] = { kind: "plain", text: current.text };
    return { lines: next, focusIndex: index, focusOffset: 0 };
  }

  if (index === 0) return null;
  const prev = lines[index - 1];
  const joinOffset = prev.text.length;
  const next = [...lines];
  next[index - 1] = { ...prev, text: prev.text + current.text };
  next.splice(index, 1);
  return { lines: next, focusIndex: index - 1, focusOffset: joinOffset };
}

export function pasteLinesAt(
  lines: ParsedBodyLine[],
  index: number,
  cursorStart: number,
  cursorEnd: number,
  pastedText: string
): { lines: ParsedBodyLine[]; focusIndex: number; focusOffset: number } | null {
  const chunks = pastedText.split(/\r?\n/);
  if (chunks.length <= 1) return null;

  const safeIdx = Math.max(0, Math.min(index, lines.length - 1));
  const current = lines[safeIdx];
  const before = current.text.slice(0, cursorStart);
  const after = current.text.slice(cursorEnd);

  const inserted: ParsedBodyLine[] = chunks.map((chunk, chunkIdx) => {
    const parsed = parseBodyLine(chunk);
    if (chunkIdx === 0) {
      return {
        ...current,
        text: before + (parsed.kind === "plain" ? parsed.text : chunk),
      };
    }
    if (chunkIdx === chunks.length - 1) {
      if (parsed.kind !== "plain") {
        return { ...parsed, text: parsed.text + after };
      }
      return {
        kind: current.kind === "checklist" || current.kind === "bullet" ? current.kind : "plain",
        checked: current.kind === "checklist" ? false : undefined,
        text: chunk + after,
      };
    }
    return parsed;
  });

  const next = [...lines];
  next.splice(safeIdx, 1, ...inserted);
  const lastIdx = safeIdx + inserted.length - 1;
  const lastText = inserted[inserted.length - 1].text;
  return {
    lines: next,
    focusIndex: lastIdx,
    focusOffset: Math.max(0, lastText.length - after.length),
  };
}

