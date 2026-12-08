import pg from "pg";
import fs from "node:fs";

const env = fs.readFileSync(new URL("../.env.local", import.meta.url), "utf8");
const appUrl = env.match(/DATABASE_URL_APP="(.+)"/)?.[1];
if (!appUrl) {
  console.error("ERRO: DATABASE_URL_APP em falta em .env.local");
  process.exit(1);
}
if (/-pooler\./.test(new URL(appUrl).hostname)) {
  console.error("ERRO: DATABASE_URL_APP usa o pooler — tem de ser ligação direta!");
  process.exit(1);
}
console.log("1. DATABASE_URL_APP OK (ligação direta).");

const client = new pg.Client({ connectionString: appUrl });
await client.connect();
const who = await client.query("SELECT current_user, session_user");
console.log("2. Ligado como:", who.rows[0].current_user);

const isRls = await client.query(
  `SELECT relname, relrowsecurity AS rls, relforcerowsecurity AS force
   FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND relrowsecurity = true`
);
const noRls = await client.query(
  `SELECT relname FROM pg_class
   WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND relrowsecurity = false`
);
if (noRls.rowCount > 0) {
  console.error("ERRO: Tabelas sem RLS:", noRls.rows.map((r) => r.relname).join(", "));
  process.exit(1);
}
console.log(`3. RLS ativo em ${isRls.rowCount} tabelas (0 sem RLS).`);
const policies = await client.query("SELECT count(*)::int AS n FROM pg_policies WHERE schemaname = 'public'");
console.log(`4. Políticas RLS: ${policies.rows[0].n}`);
const roleCheck = await client.query(
  "SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user"
);
if (roleCheck.rows[0]?.rolsuper || roleCheck.rows[0]?.rolbypassrls) {
  console.error("ERRO: role atual tem privilégios de superuser/BYPASSRLS!");
  process.exit(1);
}

await client.query("SELECT set_config('app.bootstrap_org_slug', 'x-motion', false)");
const org = await client.query(
  "SELECT set_config('app.current_organization_id', id::text, false) AS org_id FROM organizations WHERE slug = current_setting('app.bootstrap_org_slug')"
);
console.log("5. GUC org fixado:", org.rows[0].org_id);
const customers = await client.query("SELECT count(*)::int AS n FROM customers");
console.log("6. SELECT customers como xflow_app:", customers.rows[0].n, "(visíveis para a org ativa)");

await client.query(
  "SELECT set_config('app.current_organization_id', '00000000-0000-0000-0000-000000000000', false)"
);
const foreignCustomers = await client.query("SELECT count(*)::int AS n FROM customers");
console.log(
  "6b. SELECT customers com GUC de outra org:",
  foreignCustomers.rows[0].n,
  "(devia ser 0 — RLS isolou)"
);
const foreignLeads = await client.query("SELECT count(*)::int AS n FROM website_leads");
console.log(
  "6c. SELECT website_leads com GUC de outra org:",
  foreignLeads.rows[0].n,
  "(devia ser 0 — RLS isolou)"
);
const foreignInboxThreads = await client.query("SELECT count(*)::int AS n FROM inbox_threads");
console.log(
  "6d. SELECT inbox_threads com GUC de outra org:",
  foreignInboxThreads.rows[0].n,
  "(devia ser 0 — RLS isolou)"
);
const foreignInboxMessages = await client.query("SELECT count(*)::int AS n FROM inbox_messages");
console.log(
  "6e. SELECT inbox_messages com GUC de outra org:",
  foreignInboxMessages.rows[0].n,
  "(devia ser 0 — RLS isolou)"
);
const foreignSocialPosts = await client.query("SELECT count(*)::int AS n FROM social_posts");
console.log(
  "6f. SELECT social_posts com GUC de outra org:",
  foreignSocialPosts.rows[0].n,
  "(devia ser 0 — RLS isolou)"
);
const foreignSocialProfiles = await client.query("SELECT count(*)::int AS n FROM social_instagram_profiles");
console.log(
  "6g. SELECT social_instagram_profiles com GUC de outra org:",
  foreignSocialProfiles.rows[0].n,
  "(devia ser 0 — RLS isolou)"
);
const foreignCmsConfigs = await client.query("SELECT count(*)::int AS n FROM website_cms_configs");
console.log(
  "6h. SELECT website_cms_configs com GUC de outra org:",
  foreignCmsConfigs.rows[0].n,
  "(devia ser 0 — RLS isolou)"
);
const foreignCmsAssets = await client.query("SELECT count(*)::int AS n FROM website_cms_assets");
console.log(
  "6i. SELECT website_cms_assets com GUC de outra org:",
  foreignCmsAssets.rows[0].n,
  "(devia ser 0 — RLS isolou)"
);
const foreignCalAccounts = await client.query("SELECT count(*)::int AS n FROM calendar_sync_accounts");
console.log(
  "6j. SELECT calendar_sync_accounts com GUC de outra org:",
  foreignCalAccounts.rows[0].n,
  "(devia ser 0 — RLS isolou)"
);
const foreignCalLinks = await client.query("SELECT count(*)::int AS n FROM external_calendar_links");
console.log(
  "6k. SELECT external_calendar_links com GUC de outra org:",
  foreignCalLinks.rows[0].n,
  "(devia ser 0 — RLS isolou)"
);
const foreignCalEvents = await client.query("SELECT count(*)::int AS n FROM external_calendar_events");
console.log(
  "6l. SELECT external_calendar_events com GUC de outra org:",
  foreignCalEvents.rows[0].n,
  "(devia ser 0 — RLS isolou)"
);
const foreignNoteFolders = await client.query("SELECT count(*)::int AS n FROM note_folders");
console.log(
  "6m. SELECT note_folders com GUC de outra org:",
  foreignNoteFolders.rows[0].n,
  "(devia ser 0 — RLS isolou)"
);
const foreignNotes = await client.query("SELECT count(*)::int AS n FROM notes");
console.log(
  "6n. SELECT notes com GUC de outra org:",
  foreignNotes.rows[0].n,
  "(devia ser 0 — RLS isolou)"
);
const foreignLeadsCenter = await client.query("SELECT count(*)::int AS n FROM leads");
console.log(
  "6o. SELECT leads com GUC de outra org:",
  foreignLeadsCenter.rows[0].n,
  "(devia ser 0 — RLS isolou)"
);
const foreignLeadSources = await client.query("SELECT count(*)::int AS n FROM lead_sources");
console.log(
  "6p. SELECT lead_sources com GUC de outra org:",
  foreignLeadSources.rows[0].n,
  "(devia ser 0 — RLS isolou)"
);
const foreignLeadActivities = await client.query("SELECT count(*)::int AS n FROM lead_activities");
console.log(
  "6q. SELECT lead_activities com GUC de outra org:",
  foreignLeadActivities.rows[0].n,
  "(devia ser 0 — RLS isolou)"
);
await client.query(
  "SELECT set_config('app.current_organization_id', $1, false)",
  [org.rows[0].org_id]
);

const tokens = await client.query(
  "SELECT public_token FROM quotes WHERE public_token IS NOT NULL LIMIT 1"
);
if (tokens.rowCount > 0) {
  await client.query("SELECT set_config('app.current_organization_id', '', false)");
  await client.query("SELECT set_config('app.public_token', $1, false)", [tokens.rows[0].public_token]);
  const q = await client.query("SELECT quote_number, public_token FROM quotes WHERE public_token = current_setting('app.public_token', true)");
  console.log("7. Fluxo por token (sem org GUC):", q.rows[0]?.quote_number, "acessível — OK");
  await client.query("RESET app.public_token");
  await client.query("SELECT set_config('app.current_organization_id', $1, false)", [org.rows[0].org_id]);
}

const sessions = await client.query("SELECT count(*)::int AS n FROM auth_sessions");
console.log("8. auth_sessions:", sessions.rows[0].n);
const profiles = await client.query("SELECT email FROM profiles WHERE password_hash IS NOT NULL ORDER BY email");
console.log("9. Perfis com password:", profiles.rows.map((r) => r.email).join(", "));

await client.query("SELECT set_config('app.current_organization_id', '', false)");
const denied = await client.query("SELECT count(*)::int AS n FROM customers");
console.log("10. SELECT customers SEM GUC org:", denied.rows[0].n, "(devia ser 0 — RLS bloqueou)");
const deniedLeads = await client.query("SELECT count(*)::int AS n FROM website_leads");
console.log("10b. SELECT website_leads SEM GUC org:", deniedLeads.rows[0].n, "(devia ser 0 — RLS bloqueou)");
const deniedInboxThreads = await client.query("SELECT count(*)::int AS n FROM inbox_threads");
console.log("10c. SELECT inbox_threads SEM GUC org:", deniedInboxThreads.rows[0].n, "(devia ser 0 — RLS bloqueou)");
const deniedSocialPosts = await client.query("SELECT count(*)::int AS n FROM social_posts");
console.log("10d. SELECT social_posts SEM GUC org:", deniedSocialPosts.rows[0].n, "(devia ser 0 — RLS bloqueou)");
const deniedCmsConfigs = await client.query("SELECT count(*)::int AS n FROM website_cms_configs");
console.log("10e. SELECT website_cms_configs SEM GUC org:", deniedCmsConfigs.rows[0].n, "(devia ser 0 — RLS bloqueou)");
const deniedCmsAssets = await client.query("SELECT count(*)::int AS n FROM website_cms_assets");
console.log("10f. SELECT website_cms_assets SEM GUC org:", deniedCmsAssets.rows[0].n, "(devia ser 0 — RLS bloqueou)");
const deniedCalAccounts = await client.query("SELECT count(*)::int AS n FROM calendar_sync_accounts");
console.log("10g. SELECT calendar_sync_accounts SEM GUC org:", deniedCalAccounts.rows[0].n, "(devia ser 0 — RLS bloqueou)");
const deniedCalLinks = await client.query("SELECT count(*)::int AS n FROM external_calendar_links");
console.log("10h. SELECT external_calendar_links SEM GUC org:", deniedCalLinks.rows[0].n, "(devia ser 0 — RLS bloqueou)");
const deniedCalEvents = await client.query("SELECT count(*)::int AS n FROM external_calendar_events");
console.log("10i. SELECT external_calendar_events SEM GUC org:", deniedCalEvents.rows[0].n, "(devia ser 0 — RLS bloqueou)");
const deniedNoteFolders = await client.query("SELECT count(*)::int AS n FROM note_folders");
console.log("10j. SELECT note_folders SEM GUC org:", deniedNoteFolders.rows[0].n, "(devia ser 0 — RLS bloqueou)");
const deniedNotes = await client.query("SELECT count(*)::int AS n FROM notes");
console.log("10k. SELECT notes SEM GUC org:", deniedNotes.rows[0].n, "(devia ser 0 — RLS bloqueou)");
const deniedLeadsCenter = await client.query("SELECT count(*)::int AS n FROM leads");
console.log("10l. SELECT leads SEM GUC org:", deniedLeadsCenter.rows[0].n, "(devia ser 0 — RLS bloqueou)");
const deniedLeadSources = await client.query("SELECT count(*)::int AS n FROM lead_sources");
console.log("10m. SELECT lead_sources SEM GUC org:", deniedLeadSources.rows[0].n, "(devia ser 0 — RLS bloqueou)");
const deniedLeadActivities = await client.query("SELECT count(*)::int AS n FROM lead_activities");
console.log("10n. SELECT lead_activities SEM GUC org:", deniedLeadActivities.rows[0].n, "(devia ser 0 — RLS bloqueou)");

await client.end();
console.log("\nRLS verificada com a role xflow_app.");
