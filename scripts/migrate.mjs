// Aplica migrações estruturais pendentes (idempotente por deteção de colunas)
// Uso: node scripts/migrate.mjs
import pg from "pg";
import fs from "node:fs";
import { hashPassword, verifyPassword, DEMO_PASSWORD } from "./auth-crypto.mjs";

const url =
  process.env.DATABASE_URL ||
  fs.readFileSync(new URL("../.env.local", import.meta.url), "utf8").match(/DATABASE_URL="(.+)"/)?.[1];

const client = new pg.Client({ connectionString: url });
await client.connect();

const migration13 = fs.readFileSync(
  new URL("../supabase/migrations/20260828000013_employees_absences.sql", import.meta.url),
  "utf8"
);

const migration14 = fs.readFileSync(
  new URL("../supabase/migrations/20260828000014_checkin_photos_damages.sql", import.meta.url),
  "utf8"
);

const migration15 = fs.readFileSync(
  new URL("../supabase/migrations/20260828000015_films_delivery_belongings.sql", import.meta.url),
  "utf8"
);

const migration16 = fs.readFileSync(
  new URL("../supabase/migrations/20260828000016_auth_sessions.sql", import.meta.url),
  "utf8"
);

const migration17 = fs.readFileSync(
  new URL("../supabase/migrations/20260828000017_rls_policies_all.sql", import.meta.url),
  "utf8"
);

const hasColumn = async (table, column) => {
  const r = await client.query(
    `SELECT count(*)::int AS n FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 AND column_name=$2`,
    [table, column]
  );
  return r.rows[0].n > 0;
};

const hasTable = async (table) => {
  const r = await client.query(
    `SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='public' AND table_name=$1`,
    [table]
  );
  return r.rows[0].n > 0;
};

const hasPolicy = async (table, policy) => {
  const r = await client.query(
    `SELECT count(*)::int AS n FROM pg_policies WHERE schemaname='public' AND tablename=$1 AND policyname=$2`,
    [table, policy]
  );
  return r.rows[0].n > 0;
};

// 000013 — employees.email/phone + employee_absences
if (!(await hasColumn("employees", "email")) || !(await hasTable("employee_absences"))) {
  await client.query(migration13);
  console.log("OK: 20260828000013");
} else {
  console.log("20260828000013 já aplicada.");
}

// 000014 — checkin_damages.photo_id + checkins.belongings + CHECK de angles
if (!(await hasColumn("checkin_damages", "photo_id")) || !(await hasColumn("checkins", "belongings"))) {
  await client.query(migration14);
  console.log("OK: 20260828000014");
} else {
  console.log("20260828000014 já aplicada.");
}

// 000015 — films (catálogo de películas p/ simulador) + deliveries.belongings
if (!(await hasTable("films")) || !(await hasColumn("deliveries", "belongings"))) {
  await client.query(migration15);
  console.log("OK: 20260828000015");
} else {
  console.log("20260828000015 já aplicada.");
}

// 000016 — autenticação: profiles.password_hash/last_login_at + auth_sessions
if (!(await hasTable("auth_sessions")) || !(await hasColumn("profiles", "password_hash"))) {
  await client.query(migration16);
  console.log("OK: 20260828000016");
} else {
  console.log("20260828000016 já aplicada.");
}

// 000017 — RLS em todas as tabelas + políticas org_isolation_* completas
if (!(await hasPolicy("organizations", "org_isolation_organizations"))) {
  await client.query(migration17);
  console.log("OK: 20260828000017");
} else {
  console.log("20260828000017 já aplicada.");
}

// 000018 — helper current_organization_id() null-safe (RESET deixa '' em vez de NULL)
const fnSrc = await client.query(
  `SELECT p.prosrc FROM pg_proc p
   JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'current_organization_id'
   LIMIT 1`
);
if (!fnSrc.rows[0]?.prosrc.includes("NULLIF")) {
  const migration18 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000018_rls_null_safe_helper.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration18);
  console.log("OK: 20260828000018");
} else {
  console.log("20260828000018 já aplicada.");
}

// 000019 — perfis da equipa visíveis aos membros da organização (joins de UI)
const profilesPolicy = await client.query(
  `SELECT pg_get_expr(polqual, polrelid) AS expr FROM pg_policy
   WHERE polname = 'profiles_self' AND polrelid = 'public.profiles'::regclass`
);
if (!profilesPolicy.rows[0]?.expr.includes("organization_memberships")) {
  const migration19 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000019_profiles_team_visibility.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration19);
  console.log("OK: 20260828000019");
} else {
  console.log("20260828000019 já aplicada.");
}

// 000020 — políticas separadas de leitura/escrita (profiles, organization_memberships)
const hasSplit =
  (await client.query(
    `SELECT count(*)::int AS n FROM pg_policy
     WHERE polrelid = 'public.organization_memberships'::regclass
       AND polname IN ('memberships_read', 'memberships_org_write')`
  )).rows[0].n === 2;
if (!hasSplit) {
  const migration20 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000020_policies_split_read_write.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration20);
  console.log("OK: 20260828000020");
} else {
  console.log("20260828000020 já aplicada.");
}

// 000021 — preços flexíveis: políticas, rubricas, fórmulas, kits, fornecedores, linhas de custo e snapshots
const pricingTables = await client.query(
  `SELECT count(*)::int AS n FROM information_schema.tables
   WHERE table_schema='public' AND table_name='pricing_policies'`
);
if (pricingTables.rows[0].n === 0) {
  const migration21 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000021_pricing_flexibility.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration21);
  console.log("OK: 20260828000021");
} else {
  console.log("20260828000021 já aplicada.");
}

// 000022 — corretiva: completa rubricas e kits de referência (guardas por nome/código)
const missingSeed = (
  await client.query(
    `SELECT count(*)::int AS n
     FROM organizations o
     WHERE o.slug = 'x-motion'
       AND NOT EXISTS (SELECT 1 FROM pricing_expense_items pei WHERE pei.organization_id = o.id AND pei.name = 'Renda do pavilhão')`
  )
).rows[0].n;
if (missingSeed > 0) {
  const migration22 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000022_correct_pricing_seeds.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration22);
  console.log("OK: 20260828000022");
} else {
  console.log("20260828000022 já aplicada.");
}

// 000023 — fases de subcontratação: chave 'subcontracted' + referência/custo real na fase
const subletPhaseColumn = await hasColumn("work_order_phases", "supplier_service_id");
if (!subletPhaseColumn) {
  const migration23 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000023_work_order_sublet_phases.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration23);
  console.log("OK: 20260828000023");
} else {
  console.log("20260828000023 já aplicada.");
}

// 000024 — núcleo de tesouraria: transactions, categorias, recorrentes e contas
if (!(await hasTable("transactions"))) {
  const migration24 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000024_finance_treasury.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration24);
  console.log("OK: 20260828000024");
} else {
  console.log("20260828000024 já aplicada.");
}

// 000025 — rotação obrigatória de password no primeiro acesso
if (!(await hasColumn("profiles", "must_change_password"))) {
  const migration25 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000025_password_rotation.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration25);
  console.log("OK: 20260828000025");
} else {
  console.log("20260828000025 já aplicada.");
}

// 000026 — backfill dos templates de checklist nas fases criadas sem itens
const phasesWithoutChecklist = (
  await client.query(
    `SELECT count(*)::int AS n
     FROM work_order_phases ph
     WHERE NOT EXISTS (
       SELECT 1 FROM work_order_checklist_items ci WHERE ci.phase_id = ph.id
     )`
  )
).rows[0].n;
if (phasesWithoutChecklist > 0) {
  const migration26 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000026_production_checklist_backfill.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration26);
  console.log(`OK: 20260828000026 (${phasesWithoutChecklist} fase(s) preenchida(s))`);
} else {
  console.log("20260828000026 já aplicada.");
}

// 000027 — índices das tabelas filhas de check-in + consistência de assinatura
const checkinIndexes = await client.query(
  `SELECT count(*)::int AS n FROM pg_indexes
   WHERE schemaname = 'public'
     AND indexname IN ('idx_checkin_photos_checkin_angle', 'idx_checkin_damages_checkin')`
);
const signedConstraint = await client.query(
  `SELECT count(*)::int AS n FROM pg_constraint
   WHERE conname = 'checkins_signed_requires_signature'
     AND conrelid = 'public.checkins'::regclass`
);
const staleSigned = await client.query(
  `SELECT count(*)::int AS n FROM checkins
   WHERE status = 'signed' AND signature_data_url IS NULL`
);
if (
  checkinIndexes.rows[0].n < 2 ||
  signedConstraint.rows[0].n === 0 ||
  staleSigned.rows[0].n > 0
) {
  const migration27 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000027_checkin_indexes_signature_consistency.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration27);
  console.log(`OK: 20260828000027 (${staleSigned.rows[0].n} check-in(s) corrigido(s))`);
} else {
  console.log("20260828000027 já aplicada.");
}

// 000028 — índices das tabelas de QC
const qcIndexes = await client.query(
  `SELECT count(*)::int AS n FROM pg_indexes
   WHERE schemaname = 'public'
     AND indexname IN ('idx_qc_inspections_work_order', 'idx_qc_items_inspection')`
);
if (qcIndexes.rows[0].n < 2) {
  const migration28 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000028_qc_child_indexes.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration28);
  console.log("OK: 20260828000028");
} else {
  console.log("20260828000028 já aplicada.");
}

// 000029 — histórico de conversas do assistente
if (!(await hasTable("assistant_conversations"))) {
  const migration29 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000029_assistant_conversations.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration29);
  console.log("OK: 20260828000029");
} else {
  console.log("20260828000029 já aplicada.");
}

// 000030 — site público: leads do formulário e rate limit durável
if (!(await hasTable("website_leads")) || !(await hasTable("api_rate_limits"))) {
  const migration30 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000030_public_site.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration30);
  console.log("OK: 20260828000030");
} else {
  console.log("20260828000030 já aplicada.");
}

// 000031 — configurações da organização, itens universais e lead source
if (!(await hasTable("organization_settings"))) {
  const migration31 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000031_organization_settings_and_items.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration31);
  console.log("OK: 20260828000031");
} else {
  console.log("20260828000031 já aplicada.");
}

// 000032 — operações Go-Live: sinal em orçamentos, movimentos/retalhos/encomendas de stock e pós-venda
if (
  !(await hasTable("material_remnants")) ||
  !(await hasTable("purchase_orders")) ||
  !(await hasTable("material_movements")) ||
  !(await hasColumn("quotes", "deposit_status")) ||
  !(await hasColumn("deliveries", "satisfaction_rating"))
) {
  const migration32 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000032_golive_operations_and_aftersales.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration32);
  console.log("OK: 20260828000032");
} else {
  console.log("20260828000032 já aplicada.");
}

// 000033 — caixa unificada (Gmail + Instagram Direct)
if (
  !(await hasTable("inbox_channel_accounts")) ||
  !(await hasTable("inbox_threads")) ||
  !(await hasTable("inbox_messages")) ||
  !(await hasColumn("customers", "instagram_handle"))
) {
  const migration33 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000033_unified_inbox.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration33);
  console.log("OK: 20260828000033");
} else {
  console.log("20260828000033 já aplicada.");
}

// 000034 — social studio / marketing (simulador Instagram + calendário mensal)
if (
  !(await hasTable("social_instagram_profiles")) ||
  !(await hasTable("social_instagram_published_posts")) ||
  !(await hasTable("social_posts"))
) {
  const migration34 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000034_social_studio.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration34);
  console.log("OK: 20260828000034");
} else {
  console.log("20260828000034 já aplicada.");
}

// 000035 — endurecimento RLS, imutabilidade de ledgers e grants explícitos
const hasQuotesGuard = await client.query(
  `SELECT 1 FROM pg_trigger WHERE tgname = 'trg_quotes_guard_mutation' LIMIT 1`
);
if (hasQuotesGuard.rowCount === 0) {
  const migration35 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000035_security_rls_immutability.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration35);
  console.log("OK: 20260828000035");
} else {
  console.log("20260828000035 já aplicada.");
}

// 000036 — Website CMS (website_cms_configs + website_cms_assets com RLS)
if (!(await hasTable("website_cms_configs")) || !(await hasTable("website_cms_assets"))) {
  const migration36 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000036_website_cms.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration36);
  console.log("OK: 20260828000036");
} else {
  console.log("20260828000036 já aplicada.");
}

// 000037 — Google Calendar Sync (calendar_sync_accounts + external_calendar_links + external_calendar_events)
if (
  !(await hasTable("calendar_sync_accounts")) ||
  !(await hasTable("external_calendar_links")) ||
  !(await hasTable("external_calendar_events"))
) {
  const migration37 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000037_google_calendar_sync.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration37);
  console.log("OK: 20260828000037");
} else {
  console.log("20260828000037 já aplicada.");
}

// 000038 — Google Calendar: watch tempo real + campos completos (cor, recorrência, convidados, lembretes, Meet)
if (
  !(await hasColumn("calendar_sync_accounts", "watch_channel_id")) ||
  !(await hasColumn("appointments", "recurrence_rule")) ||
  !(await hasColumn("external_calendar_events", "recurrence_rule"))
) {
  const migration38 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000038_calendar_realtime_and_google_features.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration38);
  console.log("OK: 20260828000038");
} else {
  console.log("20260828000038 já aplicada.");
}

// 000039 — Finanças: transfer_to_account_id em transactions e bank_account_id em recurring_rules
if (
  !(await hasColumn("transactions", "transfer_to_account_id")) ||
  !(await hasColumn("recurring_rules", "bank_account_id"))
) {
  const migration39 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000039_finance_accounts_and_transfers.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration39);
  console.log("OK: 20260828000039");
} else {
  console.log("20260828000039 já aplicada.");
}

// 000040 — Finanças: ligação de movimentos a cliente, viatura, calendário e serviço
if (
  !(await hasColumn("transactions", "customer_id")) ||
  !(await hasColumn("transactions", "vehicle_id")) ||
  !(await hasColumn("transactions", "appointment_id")) ||
  !(await hasColumn("transactions", "service_category")) ||
  !(await hasColumn("transactions", "job_title"))
) {
  const migration40 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000040_finance_job_calendar_link.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration40);
  console.log("OK: 20260828000040");
} else {
  console.log("20260828000040 já aplicada.");
}

// 000041 — Finanças: ligação de estornos ao movimento original
if (!(await hasColumn("transactions", "reversal_of_id"))) {
  const migration41 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000041_finance_reversal_link.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration41);
  console.log("OK: 20260828000041");
} else {
  console.log("20260828000041 já aplicada.");
}

// 000042 — Finanças: edição de metadados de movimentos manuais (auditoria)
if (!(await hasColumn("transactions", "updated_at"))) {
  const migration42 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000042_finance_transaction_metadata_edit.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration42);
  console.log("OK: 20260828000042");
} else {
  console.log("20260828000042 já aplicada.");
}

// 000043 — autenticação por sessão numa única consulta (performance)
const hasAuthContextFn =
  (
    await client.query(
      `SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = 'auth_context_from_token' LIMIT 1`
    )
  ).rowCount > 0;
if (!hasAuthContextFn) {
  const migration43 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000043_auth_context_query.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration43);
  console.log("OK: 20260828000043");
} else {
  console.log("20260828000043 já aplicada.");
}

// 000044 — viaturas (arquivar) e ferramentas (CRUD)
if (!(await hasColumn("vehicles", "status"))) {
  const migration44 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000044_tools_vehicles_edit_delete.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration44);
  console.log("OK: 20260828000044");
} else {
  console.log("20260828000044 já aplicada.");
}

// 000045 — categorias de movimentos (desativar)
if (!(await hasColumn("transaction_categories", "active"))) {
  const migration45 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000045_finance_category_admin.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration45);
  console.log("OK: 20260828000045");
} else {
  console.log("20260828000045 já aplicada.");
}

// 000046 — fornecedores com estado ativo/inativo
if (!(await hasColumn("suppliers", "active"))) {
  const migration46 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000046_suppliers_active.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration46);
  console.log("OK: 20260828000046");
} else {
  console.log("20260828000046 já aplicada.");
}

// 000047 — bloco de notas estilo iPhone (note_folders + notes)
if (!(await hasTable("note_folders")) || !(await hasTable("notes"))) {
  const migration47 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000047_apple_notes.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration47);
  console.log("OK: 20260828000047");
} else {
  console.log("20260828000047 já aplicada.");
}

// 000048 — appointments.vehicle_id & bay_id opcionais (Decoração de Interiores / Comunicação Visual)
const migration48 = fs.readFileSync(
  new URL("../supabase/migrations/20260828000048_appointments_optional_vehicle.sql", import.meta.url),
  "utf8"
);
const apptNullCheck = await client.query(
  `SELECT count(*)::int AS n
   FROM information_schema.columns
   WHERE table_schema = 'public'
     AND table_name = 'appointments'
     AND column_name IN ('vehicle_id', 'bay_id')
     AND is_nullable = 'NO'`
);
if (apptNullCheck.rows[0].n > 0) {
  await client.query(migration48);
  console.log("OK: 20260828000048");
} else {
  console.log("20260828000048 já aplicada.");
}

// 000049 — Equipa X-Motion apenas com Luís Cruz (remove colaboradores demo iniciais)
const migration49 = fs.readFileSync(
  new URL("../supabase/migrations/20260828000049_solo_operator_luis_cruz.sql", import.meta.url),
  "utf8"
);
const soloCheck = await client.query(
  `SELECT
     EXISTS (SELECT 1 FROM profiles WHERE lower(email) = 'luis@xmotion.pt' AND name <> 'Luís Cruz')
     OR EXISTS (
       SELECT 1 FROM employees
       WHERE lower(email) IN ('joao@xmotion.pt','ricardo@xmotion.pt','miguel@xmotion.pt','patricia@xmotion.pt','tiago@xmotion.pt')
     ) AS needs_cleanup`
);
if (soloCheck.rows[0]?.needs_cleanup) {
  await client.query(migration49);
  console.log("OK: 20260828000049");
} else {
  console.log("20260828000049 já aplicada.");
}

// 000049 — centro de leads unificado (lead_sources + leads + lead_activities)
if (!(await hasTable("leads")) || !(await hasTable("lead_sources")) || !(await hasTable("lead_activities"))) {
  const migration49 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000049_leads_center.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration49);
  console.log("OK: 20260828000049");
} else {
  console.log("20260828000049 já aplicada.");
}

// 000050 — Time Book por peça (work_order_panels + work_order_panel_time_entries)
if (!(await hasTable("work_order_panels")) || !(await hasTable("work_order_panel_time_entries"))) {
  const migration50 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000050_work_order_panel_tracking.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration50);
  console.log("OK: 20260828000050");
} else {
  console.log("20260828000050 já aplicada.");
}

// 000051 — Picar o ponto na oficina (workshop_time_clock_entries)
if (!(await hasTable("workshop_time_clock_entries"))) {
  const migration51 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000051_workshop_attendance.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration51);
  console.log("OK: 20260828000051");
} else {
  console.log("20260828000051 já aplicada.");
}

// 000052 — Ponte automática Muse <-> X-Flow via Email (muse_email_configs + muse_email_logs)
if (!(await hasTable("muse_email_configs")) || !(await hasTable("muse_email_logs"))) {
  const migration52 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000052_muse_email_bridge.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration52);
  console.log("OK: 20260828000052");
} else {
  console.log("20260828000052 já aplicada.");
}

// 000053 — WhatsApp Cloud API integrada no Centro de Leads (lead_whatsapp_messages)
if (!(await hasTable("lead_whatsapp_messages"))) {
  const migration53 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000053_whatsapp_cloud_leads.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration53);
  console.log("OK: 20260828000053");
} else {
  console.log("20260828000053 já aplicada.");
}

// 000054 — Estado 'contacted_phone' em leads e website_leads
const hasPhoneStatusCheck = await client.query(
  `SELECT 1 FROM pg_constraint WHERE conname = 'leads_status_check' AND pg_get_constraintdef(oid) LIKE '%contacted_phone%' LIMIT 1`
);
if (hasPhoneStatusCheck.rows.length === 0) {
  const migration54 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000054_lead_status_contacted_phone.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration54);
  console.log("OK: 20260828000054");
} else {
  console.log("20260828000054 já aplicada.");
}

// 000054 — Finanças: edição completa de movimentos e conciliação de conta
const guardFnSrc = await client.query(
  `SELECT p.prosrc FROM pg_proc p
   JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'guard_transactions_mutation'
   LIMIT 1`
);
if (!guardFnSrc.rows[0]?.prosrc?.includes("'recurring'")) {
  const migration54 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000054_finance_transaction_full_edit.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration54);
  console.log("OK: 20260828000054");
} else {
  console.log("20260828000054 já aplicada.");
}

// 000055 — Finanças: categorias Vídeos, Fotos e Marketing e Publicidade
const mediaCatCheck = await client.query(
  `SELECT count(*)::int AS missing
   FROM organizations o
   CROSS JOIN (VALUES ('Vídeos'), ('Fotos'), ('Marketing e Publicidade')) AS v(name)
   WHERE NOT EXISTS (
     SELECT 1 FROM transaction_categories c
     WHERE c.organization_id = o.id AND c.name = v.name
   )`
);
if ((mediaCatCheck.rows[0]?.missing ?? 0) > 0) {
  const migration55 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000055_finance_marketing_media_categories.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration55);
  console.log("OK: 20260828000055");
} else {
  console.log("20260828000055 já aplicada.");
}

// 000056 — Finanças: categorias Vinil e PPF
const vinylPpfCheck = await client.query(
  `SELECT count(*)::int AS missing
   FROM organizations o
   CROSS JOIN (VALUES ('Vinil'), ('PPF')) AS v(name)
   WHERE NOT EXISTS (
     SELECT 1 FROM transaction_categories c
     WHERE c.organization_id = o.id AND c.name = v.name
   )`
);
if ((vinylPpfCheck.rows[0]?.missing ?? 0) > 0) {
  const migration56 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000056_finance_vinyl_ppf_categories.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration56);
  console.log("OK: 20260828000056");
} else {
  console.log("20260828000056 já aplicada.");
}

// 000057 — Finanças: dinheiro a receber (expected_receivables)
if (!(await hasTable("expected_receivables"))) {
  const migration57 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000057_finance_expected_receivables.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration57);
  console.log("OK: 20260828000057");
} else {
  console.log("20260828000057 já aplicada.");
}

// 000058 — Ficha da Obra (material, fornecedor, notas, valores e comentários)
if (
  !(await hasColumn("work_orders", "work_done_summary")) ||
  !(await hasTable("work_order_comments"))
) {
  const migration58 = fs.readFileSync(
    new URL("../supabase/migrations/20260828000058_work_order_dossier.sql", import.meta.url),
    "utf8"
  );
  await client.query(migration58);
  console.log("OK: 20260828000058");
} else {
  console.log("20260828000058 já aplicada.");
}

// Backfill de passwords demo (idempotente): só preenche password_hash IS NULL
const teamEmails = [
  "luis@xmotion.pt",
  "joao@xmotion.pt",
  "ricardo@xmotion.pt",
  "miguel@xmotion.pt",
  "patricia@xmotion.pt",
];

if (process.env.NODE_ENV !== "production" && (await hasColumn("profiles", "password_hash"))) {
  let backfilled = 0;
  for (const email of teamEmails) {
    const r = await client.query(
      "SELECT id FROM profiles WHERE lower(email) = $1 AND password_hash IS NULL LIMIT 1",
      [email]
    );
    if (r.rows.length > 0) {
      const hash = await hashPassword(DEMO_PASSWORD);
      await client.query(
        "UPDATE profiles SET password_hash = $1, must_change_password = TRUE WHERE id = $2",
        [hash, r.rows[0].id]
      );
      backfilled += 1;
    }
  }
  if (backfilled > 0) {
    console.log(`OK: password demo (com troca obrigatória) definida para ${backfilled} perfil(is).`);
  }
  console.log(
    "Nota: backfill demo aplicado. Define passwords individuais com scripts/set-password.mjs."
  );
}

// Rotação opcional: marca como obrigatória a troca de password nos perfis que
// ainda usam a password demo. Uso: node scripts/migrate.mjs --rotate-demo-passwords
if (process.argv.includes("--rotate-demo-passwords")) {
  let rotated = 0;
  for (const email of teamEmails) {
    const r = await client.query(
      "SELECT password_hash FROM profiles WHERE lower(email) = $1 AND password_hash IS NOT NULL LIMIT 1",
      [email]
    );
    const stored = r.rows[0]?.password_hash;
    if (stored && (await verifyPassword(DEMO_PASSWORD, stored))) {
      await client.query(
        "UPDATE profiles SET must_change_password = TRUE WHERE lower(email) = $1",
        [email]
      );
      rotated += 1;
    }
  }
  console.log(`OK: rotação obrigatória marcada para ${rotated} perfil(is) com password demo.`);
}

await client.end();
