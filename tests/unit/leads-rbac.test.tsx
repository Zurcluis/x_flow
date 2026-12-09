import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { LeadsCenterView } from "@/app/leads/LeadsCenterView";
import { navSectionsForRole } from "@/components/xflow/Sidebar";
import type { LeadItem } from "@/domains/leads/types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
  usePathname: () => "/leads",
}));

vi.mock("@/app/actions/leads", () => ({
  syncMetaLeadsAction: vi.fn(async () => ({ ok: true })),
  addMetaFormSourceAction: vi.fn(async () => ({ ok: true })),
  updateLeadStatusAction: vi.fn(async () => ({ ok: true })),
  logLeadWhatsappAction: vi.fn(async () => ({ ok: true })),
  convertLeadAction: vi.fn(async () => ({ ok: true })),
  createManualLeadAction: vi.fn(async () => ({ ok: true })),
  linkLeadQuoteAction: vi.fn(async () => ({ ok: true })),
  loadLeadActivitiesAction: vi.fn(async () => ({ ok: true, activities: [] })),
  logLeadEmailAction: vi.fn(async () => ({ ok: true })),
}));

const DEMO_LEADS: LeadItem[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    organizationId: "99999999-9999-4999-8999-999999999999",
    reference: "META-2026-0001",
    sourceChannel: "meta_lead_ad",
    externalLeadId: "leadgen-1",
    platform: "fb",
    adName: "VID_04_CAR_WRAP_VINIL",
    formName: "XMOTION_FORM_ORCAMENTO_V2",
    vehicleText: "Porsche Macan 2016",
    vehicleMake: "Porsche",
    vehicleModel: "Macan",
    vehicleYear: 2016,
    serviceRequested: "car_wrap",
    urgencyWindow: "este_mes",
    qualificationAnswers: { servico: "car_wrap", prazo: "este_mes" },
    contactName: "Cliente Demo 1",
    contactEmail: "demo1@example.test",
    contactPhone: "+351 910 000 001",
    phoneNormalized: "910000001",
    status: "new",
    priorityScore: 95,
    leadCreatedAt: "2026-12-08T09:00:00.000Z",
    createdAt: "2026-12-08T09:00:00.000Z",
    updatedAt: "2026-12-08T09:00:00.000Z",
    linkedQuotes: [
      {
        id: "33333333-3333-4333-8333-333333333333",
        quoteNumber: "ORC-2026-999",
        status: "sent",
        publicToken: "tok-demo-999",
        customerId: "44444444-4444-4444-8444-444444444444",
        customerName: "Cliente Demo 1",
        vehicleId: "55555555-5555-4555-8555-555555555555",
        vehicleLabel: "Porsche Macan",
        totalWithVat: 2460,
        createdAt: "2026-12-08T09:30:00.000Z",
      },
    ],
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    organizationId: "99999999-9999-4999-8999-999999999999",
    reference: "WEB-2026-0002",
    sourceChannel: "website",
    externalLeadId: "web-2",
    platform: "web",
    vehicleText: "BMW X5 2023",
    vehicleMake: "BMW",
    vehicleModel: "X5",
    vehicleYear: 2023,
    serviceRequested: "ppf",
    urgencyWindow: "1_3_meses",
    qualificationAnswers: {},
    contactName: "Cliente Demo 2",
    contactEmail: "demo2@example.test",
    contactPhone: "+351 910 000 002",
    phoneNormalized: "910000002",
    status: "contacted",
    priorityScore: 88,
    leadCreatedAt: "2026-12-07T14:00:00.000Z",
    createdAt: "2026-12-07T14:00:00.000Z",
    updatedAt: "2026-12-07T14:30:00.000Z",
  },
];

describe("Centro de Leads RBAC & UI", () => {
  it("mostra Centro de Leads (/leads) apenas a admin e workshop_manager", () => {
    const adminHrefs = navSectionsForRole("admin").flatMap((s) =>
      s.items.map((i) => i.href)
    );
    const managerHrefs = navSectionsForRole("workshop_manager").flatMap((s) =>
      s.items.map((i) => i.href)
    );
    const techHrefs = navSectionsForRole("technician").flatMap((s) =>
      s.items.map((i) => i.href)
    );

    expect(adminHrefs).toContain("/leads");
    expect(managerHrefs).toContain("/leads");
    expect(techHrefs).not.toContain("/leads");
  });

  it("renderiza viatura no centro, filtros e modal de conversão pré-preenchido", () => {
    render(
      <LeadsCenterView
        initialLeads={DEMO_LEADS}
        initialSources={[]}
        initialSummary={{
          total: 2,
          newCount: 1,
          slaAlertCount: 0,
          urgentThisMonthCount: 1,
          activePipelineCount: 1,
          wonCount: 0,
        }}
        initialSelectedLeadId={DEMO_LEADS[0].id}
        initialActivities={[]}
      />
    );

    expect(screen.getAllByText("Porsche Macan 2016").length).toBeGreaterThan(0);
    expect(screen.getAllByText("BMW X5 2023").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: /Ativas.*\(2\)/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Novas.*\(1\)/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Filtrar por origem"), {
      target: { value: "meta_lead_ad" },
    });
    expect(screen.getByRole("button", { name: /Ativas.*\(1\)/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Contactadas.*\(0\)/i })).toBeInTheDocument();

    expect(screen.getByText("Respostas do Formulário")).toBeInTheDocument();
    expect(screen.getByText("Orçamentos Enviados / Associados")).toBeInTheDocument();
    expect(screen.getByText("ORC-2026-999")).toBeInTheDocument();
    expect(screen.getByLabelText(/Mensagem WhatsApp/i)).toBeInTheDocument();
    expect(screen.getByText("Abrir WhatsApp")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Converter em Cliente e Orçamento"));
    expect(screen.getByLabelText("Marca *")).toHaveValue("Porsche");
    expect(screen.getByLabelText("Modelo *")).toHaveValue("Macan");
    expect(screen.getByLabelText("Ano")).toHaveValue(2016);
  });
});
