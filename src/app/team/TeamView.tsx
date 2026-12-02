"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Award, Pencil, Trash2, TrendingUp, UserPlus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TeamMemberFormModal } from "@/components/xflow/team/TeamMemberFormModal";
import {
  deleteTeamMemberAction,
  setTeamMemberStatusAction,
} from "@/app/actions/team";

import type { TeamMember } from "@/lib/demo-data/tools-team-data";

const STATUS_LABEL: Record<TeamMember["status"], string> = {
  disponivel: "Disponível",
  em_trabalho: "Em Tarefa",
  ausente: "Ausente",
};

export function TeamView({
  initialTeam,
  canManage,
}: {
  initialTeam: TeamMember[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [team, setTeam] = useState<TeamMember[]>(initialTeam);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<TeamMember | null>(null);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [confirmDeleteMemberId, setConfirmDeleteMemberId] = useState<string | null>(null);
  const [deletingMemberId, setDeletingMemberId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<
    { kind: "status" | "error"; message: string } | null
  >(null);

  const handleSaveMember = (member: TeamMember) => {
    setTeam((prev) => {
      const exists = prev.some((m) => m.id === member.id);
      if (exists) {
        return prev.map((m) => (m.id === member.id ? member : m));
      }
      return [member, ...prev];
    });
    setEditingMember(null);
  };

  const handleStatusChange = async (
    memberId: string,
    nextStatus: TeamMember["status"]
  ) => {
    setUpdatingStatusId(memberId);
    setStatusError(null);
    const result = await setTeamMemberStatusAction(memberId, nextStatus);
    if (result.ok) {
      setTeam((prev) =>
        prev.map((m) => (m.id === memberId ? { ...m, status: nextStatus } : m))
      );
    } else {
      setStatusError(result.error ?? "Não foi possível atualizar o estado.");
    }
    setUpdatingStatusId(null);
  };

  const handleDeleteMember = async (member: TeamMember) => {
    setDeletingMemberId(member.id);
    setFeedback(null);
    const result = await deleteTeamMemberAction(member.id);
    if (result.ok) {
      setTeam((prev) => prev.filter((m) => m.id !== member.id));
      setConfirmDeleteMemberId(null);
      setFeedback({ kind: "status", message: "Colaborador eliminado." });
      router.refresh();
    } else {
      setFeedback({
        kind: "error",
        message: result.error ?? "Não foi possível eliminar o colaborador.",
      });
    }
    setDeletingMemberId(null);
  };

  const availableCount = team.filter((member) => member.status === "disponivel").length;
  const completedJobs = team.reduce(
    (acc, member) => acc + member.completedJobsCount,
    0
  );
  const certificationCount = team.reduce(
    (acc, member) => acc + member.certifications.length,
    0
  );

  return (
    <div className="flex flex-col gap-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.04]">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight text-[#f1ede5]">
            Equipa & Especialistas Técnicos
          </h1>
          <p className="text-xs text-[#a9adae]">
            Quadro operacional, certificações registadas e atribuições em curso.
          </p>
        </div>
        {canManage && (
          <Button
            variant="primary"
            onClick={() => {
              setEditingMember(null);
              setIsModalOpen(true);
            }}
            className="self-start sm:self-auto"
          >
            <UserPlus className="h-4 w-4" />
            <span>Adicionar Colaborador</span>
          </Button>
        )}
      </div>

      {statusError && (
        <p role="alert" className="text-xs font-semibold text-[#f05a50]">
          {statusError}
        </p>
      )}

      {feedback && (
        <p
          role={feedback.kind === "error" ? "alert" : "status"}
          className={`text-xs font-semibold ${
            feedback.kind === "error" ? "text-[#f05a50]" : "text-[#68a46b]"
          }`}
        >
          {feedback.message}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#a9adae]">Colaboradores</span>
            <Users className="h-4 w-4 text-[#d3a548]" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold font-mono text-[#f1ede5]">
              {team.length} Registos
            </span>
            <span className="block text-[12px] text-[#68a46b] mt-0.5">
              {availableCount} disponíveis agora
            </span>
          </div>
        </Card>

        <Card className="p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#a9adae]">Trabalhos Concluídos</span>
            <TrendingUp className="h-4 w-4 text-[#68a46b]" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold font-mono text-[#68a46b]">
              {completedJobs} OTs
            </span>
            <span className="block text-[12px] text-[#a9adae] mt-0.5">
              Ordens concluídas atribuídas à equipa
            </span>
          </div>
        </Card>

        <Card className="p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#a9adae]">Certificações</span>
            <Award className="h-4 w-4 text-[#f7d46d]" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold font-mono text-[#f7d46d]">
              {certificationCount}
            </span>
            <span className="block text-[12px] text-[#a9adae] mt-0.5">
              Certificações registadas pelos colaboradores
            </span>
          </div>
        </Card>
      </div>

      {team.length === 0 ? (
        <Card className="flex flex-col items-center justify-center py-16 px-4 text-center">
          <Users className="h-10 w-10 text-[#8a9092] mb-3" />
          <h3 className="text-base font-semibold text-[#f1ede5]">
            Ainda não existem colaboradores registados
          </h3>
          <p className="text-xs text-[#a9adae] mt-1 max-w-sm">
            {canManage
              ? "Adiciona o primeiro colaborador para começar a atribuir trabalho."
              : "Pede a um responsável da oficina para adicionar colaboradores."}
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {team.map((member) => (
            <Card
              key={member.id}
              className="flex flex-col justify-between p-6 bg-[#101314] border border-white/[0.06] hover:border-[#d3a548]/40 transition-all duration-200"
            >
              <div className="flex flex-col gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-12 w-12 items-center justify-center rounded-md bg-[#d3a548]/15 border border-[#d3a548]/30 font-bold text-base text-[#f7d46d]">
                      {member.name.slice(0, 2).toUpperCase()}
                    </div>

                    <div className="flex flex-col">
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-base text-[#f1ede5]">{member.name}</h3>
                        <Badge variant="gold" className="text-[11px]">
                          {member.level}
                        </Badge>
                      </div>
                      <span className="text-xs text-[#d3a548] font-medium mt-0.5">
                        {member.role}
                      </span>
                    </div>
                  </div>

                  <Badge
                    variant={
                      member.status === "disponivel"
                        ? "success"
                        : member.status === "em_trabalho"
                          ? "in_progress"
                          : "outline"
                    }
                    className="text-[11px]"
                  >
                    {STATUS_LABEL[member.status]}
                  </Badge>
                </div>

                <div className="flex flex-col gap-2 p-3.5 rounded-md bg-[#15191a] border border-white/[0.03] text-xs">
                  <div className="flex items-center justify-between text-[#a9adae]">
                    <span>Especialidade:</span>
                    <strong className="text-[#f1ede5]">{member.specialty}</strong>
                  </div>

                  <div className="flex items-center justify-between text-[#a9adae]">
                    <span>Trabalhos concluídos:</span>
                    <strong className="text-[#f1ede5] font-mono">
                      {member.completedJobsCount}
                    </strong>
                  </div>

                  {(member.email || member.phone) && (
                    <div className="flex items-center justify-between text-[#a9adae]">
                      <span>Contacto:</span>
                      <strong className="text-[#f1ede5] text-right">
                        {[member.phone, member.email].filter(Boolean).join(" · ")}
                      </strong>
                    </div>
                  )}

                  {member.activeWorkOrder && (
                    <div className="flex items-center justify-between text-[#d3a548] pt-1.5 border-t border-white/[0.04]">
                      <span>Trabalho ativo:</span>
                      <strong className="font-mono text-right">
                        {member.activeWorkOrder}
                        {member.activeVehicle ? ` · ${member.activeVehicle}` : ""}
                      </strong>
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] uppercase font-bold tracking-wider text-[#8a9092]">
                    Certificações Oficiais:
                  </span>
                  {member.certifications.length === 0 ? (
                    <span className="text-[12px] text-[#8a9092]">
                      Sem certificações registadas.
                    </span>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {member.certifications.map((cert, idx) => (
                        <span
                          key={`${member.id}-${idx}`}
                          className="px-2.5 py-1 rounded-[6px] bg-[#0c0f10] border border-white/[0.06] text-[12px] text-[#a9adae] font-medium"
                        >
                          {cert}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {canManage && (
                  <div className="flex flex-col gap-2 pt-3 border-t border-white/[0.06]">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-semibold text-[#a9adae]">
                          Estado:
                        </span>
                        <select
                          value={member.status}
                          disabled={updatingStatusId === member.id}
                          onChange={(e) =>
                            handleStatusChange(
                              member.id,
                              e.target.value as TeamMember["status"]
                            )
                          }
                          aria-label={`Estado operacional de ${member.name}`}
                          className="h-8 px-2.5 rounded-sm bg-[#15191a] border border-white/[0.08] text-xs text-[#f1ede5] cursor-pointer"
                        >
                          <option value="disponivel">Disponível</option>
                          <option value="em_trabalho">Em Tarefa</option>
                          <option value="ausente">Ausente</option>
                        </select>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditingMember(member);
                            setIsModalOpen(true);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Editar</span>
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={deletingMemberId === member.id}
                          onClick={() => setConfirmDeleteMemberId(member.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Eliminar</span>
                        </Button>
                      </div>
                    </div>

                    {confirmDeleteMemberId === member.id && (
                      <div className="flex flex-col gap-2 rounded-md bg-[#2b1616] border border-[#f05a50]/30 p-3">
                        <span className="text-xs font-semibold text-[#f05a50]">
                          Eliminar colaborador? As ausências associadas também serão removidas.
                        </span>
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={deletingMemberId === member.id}
                            onClick={() => setConfirmDeleteMemberId(null)}
                          >
                            <span>Cancelar</span>
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            disabled={deletingMemberId === member.id}
                            onClick={() => handleDeleteMember(member)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>
                              {deletingMemberId === member.id
                                ? "A eliminar..."
                                : "Confirmar eliminação"}
                            </span>
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {canManage && (
        <TeamMemberFormModal
          isOpen={isModalOpen}
          onClose={() => {
            setIsModalOpen(false);
            setEditingMember(null);
          }}
          onSave={handleSaveMember}
          initialData={editingMember ?? undefined}
        />
      )}
    </div>
  );
}
