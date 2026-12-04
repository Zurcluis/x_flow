import { NotesWorkspace } from "@/components/xflow/notes/NotesWorkspace";
import { listCustomers } from "@/server/customers";
import { listNoteFolders, listNotes } from "@/server/notes";
import { listVehicles } from "@/server/vehicles";
import { requireRole } from "@/server/auth";
import { SCHEDULING_ROLES } from "@/lib/roles";

export const dynamic = "force-dynamic";

export default async function NotesPage() {
  const auth = await requireRole(SCHEDULING_ROLES);

  const [folders, notes, vehicles, customers] = await Promise.all([
    listNoteFolders(auth.organizationId, auth.profileId),
    listNotes(auth.organizationId, auth.profileId),
    listVehicles(auth.organizationId),
    listCustomers(auth.organizationId, { includeFinancials: false }),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col justify-between gap-2 border-b border-white/[0.04] pb-3 sm:flex-row sm:items-center">
        <div className="flex flex-col">
          <span className="text-xs font-medium text-[#a9adae]">
            Apontamentos Rápidos &amp; Checklists
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-[#f1ede5]">
            Bloco de Notas
          </h1>
        </div>
        <p className="text-xs text-[#8a9092]">
          Gravação automática em tempo real · Privado por omissão ou partilhável com a equipa.
        </p>
      </div>

      <NotesWorkspace
        initialFolders={folders}
        initialNotes={notes}
        currentUserId={auth.profileId}
        vehicles={vehicles.map((v) => ({
          id: v.id,
          label: `${v.make} ${v.model} (${v.plateDisplay})`,
          customerId: v.currentOwner?.customerId ?? null,
        }))}
        customers={customers.map((c) => ({
          id: c.id,
          name: c.name,
        }))}
      />
    </div>
  );
}
