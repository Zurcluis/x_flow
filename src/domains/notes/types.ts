export interface NoteFolder {
  id: string;
  organizationId: string;
  profileId: string | null;
  name: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface NoteItem {
  id: string;
  organizationId: string;
  profileId: string;
  authorName?: string;
  folderId: string | null;
  folderName?: string | null;
  title: string;
  body: string;
  pinned: boolean;
  pinnedAt?: string | null;
  isShared: boolean;
  vehicleId?: string | null;
  vehicleLabel?: string | null;
  customerId?: string | null;
  customerName?: string | null;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type NoteSmartFolder = "all" | "pinned" | "checklists" | "unfiled" | "trash";

export type NoteTimeGroupKey =
  | "pinned"
  | "today"
  | "yesterday"
  | "last7days"
  | "last30days"
  | "older";

export interface NoteChecklistLine {
  lineIndex: number;
  text: string;
  checked: boolean;
}
