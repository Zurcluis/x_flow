import { getDb } from "@/lib/db";
import { postgresDateKey, todayWorkshopDateKey } from "@/domains/calendar/datetime";
import {
  isIsoDate,
  isIsoDateTime,
  isMoneyAmount,
  isPositiveMoneyAmount,
  isUuid,
  roundMoney,
} from "@/domains/finance/validation";
import { remainingFixedCostsThisMonth } from "@/domains/finance/presentation";
import {
  BankAccount,
  BankAccountCreateInput,
  BankAccountUpdateInput,
  RecurringRule,
  RecurringRuleCreateInput,
  RecurringRuleUpdateInput,
  Transaction,
  TransactionCategory,
  TransactionCategoryInput,
  TransactionCreateInput,
  TransactionMetadataUpdateInput,
  TreasuryAnalytics,
  TreasurySummary,
} from "@/domains/finance/types";

type Row = Record<string, unknown>;

const DEFAULT_CATEGORIES: Array<{
  name: string;
  kind: TransactionCategory["kind"];
  isRecurring: boolean;
}> = [
  { name: "Cobrança de faturas", kind: "other", isRecurring: false },
  { name: "Serviços oficina", kind: "other", isRecurring: false },
  { name: "Receitas avulsas", kind: "other", isRecurring: false },
  { name: "Renda do pavilhão", kind: "rent", isRecurring: true },
  { name: "Salários e ordenados", kind: "payroll", isRecurring: true },
  { name: "Segurança Social", kind: "payroll", isRecurring: true },
  { name: "Contabilidade", kind: "operational", isRecurring: true },
  { name: "Seguros", kind: "operational", isRecurring: true },
  { name: "Luz", kind: "operational", isRecurring: true },
  { name: "Água", kind: "operational", isRecurring: true },
  { name: "Limpeza", kind: "operational", isRecurring: true },
  { name: "Marketing", kind: "marketing", isRecurring: true },
  { name: "Acordo de transição", kind: "other", isRecurring: true },
  { name: "Consumíveis e materiais", kind: "supplier", isRecurring: false },
  { name: "Ferramentas e equipamento", kind: "supplier", isRecurring: false },
  { name: "Combustível e deslocações", kind: "operational", isRecurring: false },
  { name: "Serviços subcontratados", kind: "supplier", isRecurring: false },
  { name: "Impostos — IVA", kind: "tax", isRecurring: true },
  { name: "Impostos — Segurança Social", kind: "tax", isRecurring: true },
  { name: "Impostos — IRC", kind: "tax", isRecurring: true },
  { name: "Outros", kind: "other", isRecurring: false },
];

const DEFAULT_RECURRING: Array<{
  name: string;
  category: string;
  amount: number;
  dayOfMonth: number;
  notes?: string;
}> = [
  { name: "Renda do pavilhão", category: "Renda do pavilhão", amount: 630.74, dayOfMonth: 1 },
  {
    name: "Acordo de transição — a formalizar",
    category: "Acordo de transição",
    amount: 833.33,
    dayOfMonth: 5,
    notes: "Acordo verbal ativo, por formalizar (20.000 € em 24 meses).",
  },
  { name: "Marketing", category: "Marketing", amount: 500.0, dayOfMonth: 5 },
  { name: "Contabilidade externa", category: "Contabilidade", amount: 170.73, dayOfMonth: 10 },
  { name: "Seguro", category: "Seguros", amount: 80.0, dayOfMonth: 10 },
  { name: "Multirriscos", category: "Seguros", amount: 33.83, dayOfMonth: 10 },
  { name: "Luz", category: "Luz", amount: 81.3, dayOfMonth: 15 },
  { name: "Água", category: "Água", amount: 65.04, dayOfMonth: 15 },
  { name: "Limpeza", category: "Limpeza", amount: 56.91, dayOfMonth: 15 },
];

function num(value: unknown): number {
  return value === null || value === undefined ? 0 : Number(value);
}

function iso(value: unknown): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

const ensuredTreasuryDefaults = new Map<string, Promise<void>>();

export async function ensureDefaultCategories(organizationId: string): Promise<void> {
  let pending = ensuredTreasuryDefaults.get(organizationId);
  if (!pending) {
    pending = seedDefaultCategories(organizationId);
    ensuredTreasuryDefaults.set(organizationId, pending);
    pending.catch(() => {
      ensuredTreasuryDefaults.delete(organizationId);
    });
  }
  return pending;
}

async function seedDefaultCategories(organizationId: string): Promise<void> {
  const client = await getDb().connect();
  try {
    await client.query("BEGIN");
    for (const c of DEFAULT_CATEGORIES) {
      await client.query(
        `INSERT INTO transaction_categories (organization_id, name, kind, is_recurring)
         VALUES ($1,$2,$3,$4) ON CONFLICT (organization_id, name) DO NOTHING`,
        [organizationId, c.name, c.kind, c.isRecurring]
      );
    }
    await client.query(
      `INSERT INTO bank_accounts (organization_id, name, iban, bic, kind)
       VALUES ($1,'Millennium BCP','PT50.0036.0096.99100129889.26','MPIOPTPL','bank')
       ON CONFLICT (organization_id, name) DO NOTHING`,
      [organizationId]
    );
    await client.query(
      `INSERT INTO bank_accounts (organization_id, name, kind)
       VALUES ($1,'Caixa','cash') ON CONFLICT (organization_id, name) DO NOTHING`,
      [organizationId]
    );

    const { rows: categoryRows } = await client.query<Row>(
      `SELECT id, name FROM transaction_categories WHERE organization_id = $1`,
      [organizationId]
    );
    const categoryIdByName = new Map(categoryRows.map((r) => [String(r.name), String(r.id)]));

    const { rows: ruleRows } = await client.query<Row>(
      `SELECT name FROM recurring_rules WHERE organization_id = $1`,
      [organizationId]
    );
    const existingRules = new Set(ruleRows.map((r) => String(r.name)));
    for (const r of DEFAULT_RECURRING) {
      if (existingRules.has(r.name)) continue;
      await client.query(
        `INSERT INTO recurring_rules (organization_id, name, category_id, type, amount, frequency, day_of_month, notes)
         VALUES ($1,$2,$3,'expense',$4,'monthly',$5,$6)`,
        [organizationId, r.name, categoryIdByName.get(r.category) ?? null, r.amount.toFixed(2), r.dayOfMonth, r.notes ?? null]
      );
    }
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

export async function listCategories(
  organizationId: string,
  options: { includeInactive?: boolean } = {}
): Promise<TransactionCategory[]> {
  const { rows } = await getDb().query<Row>(
    `SELECT * FROM transaction_categories
     WHERE organization_id = $1
       ${options.includeInactive ? "" : "AND active = TRUE"}
     ORDER BY kind, name`,
    [organizationId]
  );
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    kind: (r.kind as TransactionCategory["kind"]) ?? "other",
    isRecurring: Boolean(r.is_recurring),
    vatDefaultRate: num(r.vat_default_rate),
    active: r.active === undefined ? true : Boolean(r.active),
  }));
}

const CATEGORY_KINDS = new Set<TransactionCategory["kind"]>([
  "operational",
  "tax",
  "payroll",
  "rent",
  "marketing",
  "supplier",
  "other",
]);

function validatedCategoryName(value: unknown): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error("O nome da categoria é obrigatório.");
  }
  const name = value.trim();
  if (name.length > 120) throw new Error("O nome da categoria é demasiado longo.");
  return name;
}

function validatedCategoryKind(value: unknown): TransactionCategory["kind"] {
  const kind = String(value) as TransactionCategory["kind"];
  if (!CATEGORY_KINDS.has(kind)) throw new Error("Tipo de categoria inválido.");
  return kind;
}

function validatedVatRate(value: unknown): number {
  const rate = Number(value ?? 0);
  if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
    throw new Error("A taxa de IVA tem de estar entre 0 e 100.");
  }
  return rate;
}

export async function createCategory(
  organizationId: string,
  input: TransactionCategoryInput
): Promise<string> {
  const { rows } = await getDb().query<Row>(
    `INSERT INTO transaction_categories (organization_id, name, kind, is_recurring, vat_default_rate)
     VALUES ($1,$2,$3,$4,$5) RETURNING id`,
    [
      organizationId,
      validatedCategoryName(input.name),
      validatedCategoryKind(input.kind),
      Boolean(input.isRecurring),
      validatedVatRate(input.vatDefaultRate).toFixed(2),
    ]
  );
  return String(rows[0].id);
}

export async function updateCategory(
  organizationId: string,
  categoryId: string,
  input: TransactionCategoryInput
): Promise<void> {
  if (!isUuid(categoryId)) throw new Error("Categoria não encontrada.");
  const { rowCount } = await getDb().query(
    `UPDATE transaction_categories
     SET name = $3, kind = $4, is_recurring = $5, vat_default_rate = $6
     WHERE id = $1 AND organization_id = $2`,
    [
      categoryId,
      organizationId,
      validatedCategoryName(input.name),
      validatedCategoryKind(input.kind),
      Boolean(input.isRecurring),
      validatedVatRate(input.vatDefaultRate).toFixed(2),
    ]
  );
  if (!rowCount) throw new Error("Categoria não encontrada.");
}

export async function setCategoryActive(
  organizationId: string,
  categoryId: string,
  active: boolean
): Promise<void> {
  if (!isUuid(categoryId)) throw new Error("Categoria não encontrada.");
  const { rowCount } = await getDb().query(
    `UPDATE transaction_categories SET active = $3
     WHERE id = $1 AND organization_id = $2`,
    [categoryId, organizationId, Boolean(active)]
  );
  if (!rowCount) throw new Error("Categoria não encontrada.");
}

export async function listBankAccounts(organizationId: string): Promise<BankAccount[]> {
  const { rows } = await getDb().query<Row>(
    `SELECT
       b.*,
       COALESCE((
         SELECT SUM(
           CASE
             WHEN t.type = 'income' AND t.bank_account_id = b.id THEN t.amount
             WHEN t.type = 'expense' AND t.bank_account_id = b.id THEN -t.amount
             WHEN t.type = 'transfer' AND t.bank_account_id = b.id THEN -t.amount
             WHEN t.type = 'transfer' AND t.transfer_to_account_id = b.id THEN t.amount
             ELSE 0
           END
         )
         FROM transactions t
         WHERE t.organization_id = b.organization_id
           AND (t.bank_account_id = b.id OR t.transfer_to_account_id = b.id)
       ), 0) AS movements_delta
     FROM bank_accounts b
     WHERE b.organization_id = $1 AND b.active = TRUE
     ORDER BY b.kind, b.name`,
    [organizationId]
  );
  return rows.map((r) => {
    const initialBalance = num(r.initial_balance);
    const delta = num(r.movements_delta);
    return {
      id: String(r.id),
      name: String(r.name),
      iban: (r.iban as string) ?? undefined,
      bic: (r.bic as string) ?? undefined,
      kind: (r.kind as BankAccount["kind"]) ?? "bank",
      initialBalance,
      currentBalance: roundMoney(initialBalance + delta),
      active: Boolean(r.active),
    };
  });
}

export async function updateBankAccount(
  organizationId: string,
  accountId: string,
  input: BankAccountUpdateInput
): Promise<void> {
  if (!isUuid(accountId)) throw new Error("Conta não encontrada.");
  const name = input.name?.trim();
  if (!name) throw new Error("O nome da conta é obrigatório.");
  if (!["bank", "cash", "mbway"].includes(input.kind)) {
    throw new Error("Tipo de conta inválido.");
  }
  const { rowCount } = await getDb().query(
    `UPDATE bank_accounts
     SET name = $3, kind = $4, iban = $5, bic = $6
     WHERE id = $1 AND organization_id = $2 AND active = TRUE`,
    [
      accountId,
      organizationId,
      name.slice(0, 120),
      input.kind,
      input.iban?.trim().slice(0, 34) || null,
      input.bic?.trim().slice(0, 11) || null,
    ]
  );
  if (!rowCount) throw new Error("Conta não encontrada.");
}

export async function deleteBankAccount(
  organizationId: string,
  accountId: string
): Promise<void> {
  if (!isUuid(accountId)) throw new Error("Conta não encontrada.");
  const { rows } = await getDb().query<Row>(
    `SELECT
       (SELECT count(*)::int FROM transactions
         WHERE organization_id = $1
           AND (bank_account_id = $2 OR transfer_to_account_id = $2)) AS txs,
       (SELECT count(*)::int FROM recurring_rules
         WHERE organization_id = $1 AND bank_account_id = $2) AS rules`,
    [organizationId, accountId]
  );
  if (Number(rows[0].txs) > 0 || Number(rows[0].rules) > 0) {
    throw new Error(
      "Esta conta tem movimentos ou rubricas associadas e não pode ser eliminada."
    );
  }
  const { rowCount } = await getDb().query(
    `DELETE FROM bank_accounts WHERE id = $1 AND organization_id = $2`,
    [accountId, organizationId]
  );
  if (!rowCount) throw new Error("Conta não encontrada.");
}

export async function updateBankAccountInitialBalance(
  organizationId: string,
  accountId: string,
  initialBalance: number
): Promise<void> {
  if (!isUuid(accountId)) throw new Error("Conta não encontrada.");
  if (!isMoneyAmount(initialBalance)) {
    throw new Error("O saldo inicial tem de ser um valor igual ou superior a zero.");
  }
  const { rowCount } = await getDb().query(
    `UPDATE bank_accounts SET initial_balance = $3 WHERE id = $1 AND organization_id = $2 AND active = TRUE`,
    [accountId, organizationId, initialBalance.toFixed(2)]
  );
  if (rowCount === 0) throw new Error("Conta não encontrada.");
}

export async function createBankAccount(
  organizationId: string,
  input: BankAccountCreateInput
): Promise<string> {
  const name = input.name?.trim();
  if (!name) throw new Error("O nome da conta é obrigatório.");
  if (!["bank", "cash", "mbway"].includes(input.kind)) {
    throw new Error("Tipo de conta inválido.");
  }
  const initialBalance = input.initialBalance ?? 0;
  if (!isMoneyAmount(initialBalance)) {
    throw new Error("O saldo inicial tem de ser igual ou superior a zero.");
  }
  const { rows } = await getDb().query<Row>(
    `INSERT INTO bank_accounts (organization_id, name, iban, bic, kind, initial_balance)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [
      organizationId,
      name.slice(0, 120),
      input.iban?.trim().slice(0, 34) || null,
      input.bic?.trim().slice(0, 11) || null,
      input.kind,
      initialBalance.toFixed(2),
    ]
  );
  return String(rows[0].id);
}

export async function listRecurringRules(organizationId: string): Promise<RecurringRule[]> {
  const { rows } = await getDb().query<Row>(
    `SELECT r.*, c.name AS category_name, b.name AS bank_account_name
     FROM recurring_rules r
     LEFT JOIN transaction_categories c ON c.id = r.category_id
       AND c.organization_id = r.organization_id
     LEFT JOIN bank_accounts b ON b.id = r.bank_account_id
       AND b.organization_id = r.organization_id
     WHERE r.organization_id = $1 ORDER BY r.type, r.amount DESC`,
    [organizationId]
  );
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    categoryId: r.category_id ? String(r.category_id) : undefined,
    categoryName: (r.category_name as string) ?? undefined,
    bankAccountId: r.bank_account_id ? String(r.bank_account_id) : undefined,
    bankAccountName: (r.bank_account_name as string) ?? undefined,
    type: (r.type as RecurringRule["type"]) ?? "expense",
    amount: num(r.amount),
    vatRate: num(r.vat_rate),
    frequency: (r.frequency as RecurringRule["frequency"]) ?? "monthly",
    dayOfMonth: num(r.day_of_month),
    startsAt: postgresDateKey(r.starts_at),
    endsAt: r.ends_at ? postgresDateKey(r.ends_at) : undefined,
    active: Boolean(r.active),
    notes: (r.notes as string) ?? undefined,
  }));
}

export async function createRecurringRule(
  organizationId: string,
  input: RecurringRuleCreateInput
): Promise<void> {
  if (!input.name?.trim()) throw new Error("O nome da rubrica é obrigatório.");
  if (input.type !== "income" && input.type !== "expense") {
    throw new Error("Tipo de rubrica inválido.");
  }
  if (!isPositiveMoneyAmount(input.amount)) {
    throw new Error("O valor tem de ser um número superior a zero.");
  }
  const frequency = input.frequency ?? "monthly";
  if (!["monthly", "quarterly", "yearly"].includes(frequency)) {
    throw new Error("Frequência inválida.");
  }
  const dayOfMonth = input.dayOfMonth ?? 1;
  if (!Number.isInteger(dayOfMonth) || dayOfMonth < 1 || dayOfMonth > 31) {
    throw new Error("O dia do mês tem de estar entre 1 e 31.");
  }
  const vatRate = input.vatRate ?? 0;
  if (!isMoneyAmount(vatRate) || vatRate > 100) {
    throw new Error("A taxa de IVA tem de estar entre 0 e 100.");
  }
  if (input.endsAt && !isIsoDate(input.endsAt)) {
    throw new Error("Data de fim inválida.");
  }
  if (input.categoryId && !isUuid(input.categoryId)) {
    throw new Error("Categoria inválida.");
  }
  if (input.bankAccountId && !isUuid(input.bankAccountId)) {
    throw new Error("Conta inválida.");
  }
  if (input.categoryId) {
    const { rows } = await getDb().query<Row>(
      `SELECT 1 FROM transaction_categories WHERE id = $1 AND organization_id = $2 LIMIT 1`,
      [input.categoryId, organizationId]
    );
    if (rows.length === 0) throw new Error("Categoria não encontrada.");
  }
  if (input.bankAccountId) {
    const { rows } = await getDb().query<Row>(
      `SELECT 1 FROM bank_accounts WHERE id = $1 AND organization_id = $2 AND active = TRUE LIMIT 1`,
      [input.bankAccountId, organizationId]
    );
    if (rows.length === 0) throw new Error("Conta não encontrada.");
  }
  await getDb().query(
    `INSERT INTO recurring_rules
      (organization_id, name, category_id, bank_account_id, type, amount, vat_rate, frequency, day_of_month, ends_at, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      organizationId,
      input.name.trim().slice(0, 160),
      input.categoryId || null,
      input.bankAccountId || null,
      input.type,
      input.amount.toFixed(2),
      vatRate.toFixed(2),
      frequency,
      dayOfMonth,
      input.endsAt || null,
      input.notes?.trim().slice(0, 2000) || null,
    ]
  );
}

export async function updateRecurringRule(
  organizationId: string,
  ruleId: string,
  input: RecurringRuleUpdateInput
): Promise<void> {
  if (!isUuid(ruleId)) throw new Error("Rubrica recorrente não encontrada.");
  if (input.name !== undefined && !input.name.trim()) {
    throw new Error("O nome da rubrica é obrigatório.");
  }
  if (input.type !== undefined && input.type !== "income" && input.type !== "expense") {
    throw new Error("Tipo de rubrica inválido.");
  }
  if (input.amount !== undefined && !isPositiveMoneyAmount(input.amount)) {
    throw new Error("O valor tem de ser um número superior a zero.");
  }
  if (input.frequency !== undefined && !["monthly", "quarterly", "yearly"].includes(input.frequency)) {
    throw new Error("Frequência inválida.");
  }
  if (
    input.dayOfMonth !== undefined &&
    (!Number.isInteger(input.dayOfMonth) || input.dayOfMonth < 1 || input.dayOfMonth > 31)
  ) {
    throw new Error("O dia do mês tem de estar entre 1 e 31.");
  }
  if (input.vatRate !== undefined && (!isMoneyAmount(input.vatRate) || input.vatRate > 100)) {
    throw new Error("A taxa de IVA tem de estar entre 0 e 100.");
  }
  if (input.endsAt && !isIsoDate(input.endsAt)) {
    throw new Error("Data de fim inválida.");
  }
  if (input.categoryId && !isUuid(input.categoryId)) {
    throw new Error("Categoria inválida.");
  }
  if (input.bankAccountId && !isUuid(input.bankAccountId)) {
    throw new Error("Conta inválida.");
  }

  const db = getDb();
  const { rows: existingRows } = await db.query<Row>(
    `SELECT * FROM recurring_rules WHERE id = $1 AND organization_id = $2 LIMIT 1`,
    [ruleId, organizationId]
  );
  if (existingRows.length === 0) throw new Error("Rubrica recorrente não encontrada.");
  const cur = existingRows[0];

  await db.query(
    `UPDATE recurring_rules
     SET name = $3,
         type = $4,
         amount = $5,
         category_id = $6,
         bank_account_id = $7,
         vat_rate = $8,
         frequency = $9,
         day_of_month = $10,
         ends_at = $11,
         notes = $12
     WHERE id = $1 AND organization_id = $2`,
    [
      ruleId,
      organizationId,
      input.name !== undefined ? input.name.trim().slice(0, 160) : String(cur.name),
      input.type ?? String(cur.type),
      input.amount !== undefined ? input.amount.toFixed(2) : num(cur.amount).toFixed(2),
      input.categoryId === undefined ? cur.category_id : input.categoryId || null,
      input.bankAccountId === undefined ? cur.bank_account_id : input.bankAccountId || null,
      input.vatRate !== undefined ? input.vatRate.toFixed(2) : num(cur.vat_rate).toFixed(2),
      input.frequency ?? String(cur.frequency),
      input.dayOfMonth ?? num(cur.day_of_month),
      input.endsAt === undefined ? cur.ends_at : input.endsAt || null,
      input.notes === undefined ? cur.notes : input.notes?.trim().slice(0, 2000) || null,
    ]
  );
}

export async function deleteRecurringRule(
  organizationId: string,
  ruleId: string
): Promise<void> {
  if (!isUuid(ruleId)) throw new Error("Rubrica recorrente não encontrada.");
  const db = getDb();
  const { rows: used } = await db.query<Row>(
    `SELECT 1 FROM transactions WHERE organization_id = $1 AND recurring_rule_id = $2 LIMIT 1`,
    [organizationId, ruleId]
  );
  if (used.length > 0) {
    throw new Error("Esta rubrica já tem movimentos lançados; desativa-a em vez de eliminar.");
  }
  const { rowCount } = await db.query(
    `DELETE FROM recurring_rules WHERE id = $1 AND organization_id = $2`,
    [ruleId, organizationId]
  );
  if (rowCount === 0) throw new Error("Rubrica recorrente não encontrada.");
}

export async function toggleRecurringRule(
  organizationId: string,
  ruleId: string,
  active: boolean
): Promise<void> {
  if (!isUuid(ruleId)) throw new Error("Rubrica recorrente não encontrada.");
  const { rowCount } = await getDb().query(
    `UPDATE recurring_rules SET active = $3 WHERE id = $1 AND organization_id = $2`,
    [ruleId, organizationId, active]
  );
  if (rowCount === 0) throw new Error("Rubrica recorrente não encontrada.");
}

export async function createTransaction(
  organizationId: string,
  profileId: string | undefined,
  input: TransactionCreateInput
): Promise<string> {
  if (input.type !== "income" && input.type !== "expense" && input.type !== "transfer") {
    throw new Error("Tipo de movimento inválido.");
  }
  if (!isIsoDateTime(input.occurredAt)) {
    throw new Error("A data do movimento é inválida.");
  }
  if (!isPositiveMoneyAmount(input.amount)) {
    throw new Error("O valor tem de ser um número superior a zero.");
  }
  const vatAmount = input.type === "transfer" ? 0 : input.vatAmount ?? 0;
  if (!isMoneyAmount(vatAmount) || vatAmount > input.amount) {
    throw new Error("O IVA não pode ser negativo nem superior ao valor do movimento.");
  }
  if (input.categoryId && !isUuid(input.categoryId)) {
    throw new Error("Categoria inválida.");
  }
  if (input.bankAccountId && !isUuid(input.bankAccountId)) {
    throw new Error("Conta inválida.");
  }
  if (input.transferToAccountId && !isUuid(input.transferToAccountId)) {
    throw new Error("Conta de destino inválida.");
  }
  if (input.customerId && !isUuid(input.customerId)) {
    throw new Error("Cliente inválido.");
  }
  if (input.vehicleId && !isUuid(input.vehicleId)) {
    throw new Error("Viatura inválida.");
  }
  if (input.appointmentId && !isUuid(input.appointmentId)) {
    throw new Error("Marcação do calendário inválida.");
  }
  if (input.type === "transfer") {
    if (!input.bankAccountId || !input.transferToAccountId) {
      throw new Error("Seleciona a conta de origem e a conta de destino.");
    }
    if (input.bankAccountId === input.transferToAccountId) {
      throw new Error("A conta de origem e destino têm de ser diferentes.");
    }
  }
  const db = getDb();
  if (input.categoryId && input.type !== "transfer") {
    const { rows } = await db.query<Row>(
      `SELECT 1 FROM transaction_categories WHERE id = $1 AND organization_id = $2 LIMIT 1`,
      [input.categoryId, organizationId]
    );
    if (rows.length === 0) throw new Error("Categoria não encontrada.");
  }
  if (input.bankAccountId) {
    const { rows } = await db.query<Row>(
      `SELECT 1 FROM bank_accounts WHERE id = $1 AND organization_id = $2 AND active = TRUE LIMIT 1`,
      [input.bankAccountId, organizationId]
    );
    if (rows.length === 0) throw new Error("Conta não encontrada.");
  }
  if (input.transferToAccountId && input.type === "transfer") {
    const { rows } = await db.query<Row>(
      `SELECT 1 FROM bank_accounts WHERE id = $1 AND organization_id = $2 AND active = TRUE LIMIT 1`,
      [input.transferToAccountId, organizationId]
    );
    if (rows.length === 0) throw new Error("Conta de destino não encontrada.");
  }
  if (input.customerId && input.type !== "transfer") {
    const { rows } = await db.query<Row>(
      `SELECT 1 FROM customers WHERE id = $1 AND organization_id = $2 LIMIT 1`,
      [input.customerId, organizationId]
    );
    if (rows.length === 0) throw new Error("Cliente não encontrado.");
  }
  if (input.vehicleId && input.type !== "transfer") {
    const { rows } = await db.query<Row>(
      `SELECT 1 FROM vehicles WHERE id = $1 AND organization_id = $2 LIMIT 1`,
      [input.vehicleId, organizationId]
    );
    if (rows.length === 0) throw new Error("Viatura não encontrada.");
  }
  if (input.appointmentId && input.type !== "transfer") {
    const { rows } = await db.query<Row>(
      `SELECT 1 FROM appointments WHERE id = $1 AND organization_id = $2 LIMIT 1`,
      [input.appointmentId, organizationId]
    );
    if (rows.length === 0) throw new Error("Marcação não encontrada.");
  }
  const { rows } = await db.query<Row>(
    `INSERT INTO transactions
      (organization_id, type, occurred_at, amount, category_id, bank_account_id, transfer_to_account_id,
       customer_id, vehicle_id, appointment_id, service_category, job_title,
       description, payment_method, reference, vat_amount, source_type, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'manual',$17) RETURNING id`,
    [
      organizationId,
      input.type,
      input.occurredAt,
      input.amount.toFixed(2),
      input.type === "transfer" ? null : input.categoryId || null,
      input.bankAccountId || null,
      input.type === "transfer" ? input.transferToAccountId || null : null,
      input.type === "transfer" ? null : input.customerId || null,
      input.type === "transfer" ? null : input.vehicleId || null,
      input.type === "transfer" ? null : input.appointmentId || null,
      input.type === "transfer" ? null : input.serviceCategory?.trim().slice(0, 120) || null,
      input.type === "transfer" ? null : input.jobTitle?.trim().slice(0, 200) || null,
      input.description?.trim().slice(0, 400) || null,
      input.paymentMethod ?? "bank_transfer",
      input.reference?.trim().slice(0, 120) || null,
      vatAmount.toFixed(2),
      profileId ?? null,
    ]
  );
  return String(rows[0].id);
}

export async function reverseTransaction(
  organizationId: string,
  profileId: string | undefined,
  transactionId: string
): Promise<string> {
  if (!isUuid(transactionId)) throw new Error("Movimento não encontrado.");
  const db = getDb();
  const client = await db.connect();
  try {
    await client.query("BEGIN");

    const { rows } = await client.query<Row>(
      `SELECT t.*, c.name AS category_name
       FROM transactions t
       LEFT JOIN transaction_categories c ON c.id = t.category_id
         AND c.organization_id = t.organization_id
       WHERE t.id = $1 AND t.organization_id = $2
       LIMIT 1
       FOR UPDATE OF t`,
      [transactionId, organizationId]
    );
    if (rows.length === 0) throw new Error("Movimento não encontrado.");
    const orig = rows[0];
    if (orig.reversal_of_id) {
      throw new Error("Este movimento já é um estorno e não pode ser estornado.");
    }

    const { rows: alreadyReversed } = await client.query<Row>(
      `SELECT 1 FROM transactions
       WHERE organization_id = $1 AND reversal_of_id = $2
       LIMIT 1`,
      [organizationId, transactionId]
    );
    if (alreadyReversed.length > 0) throw new Error("Este movimento já foi estornado.");

    const origType = String(orig.type) as Transaction["type"];
    const reversedType: Transaction["type"] =
      origType === "income" ? "expense" : origType === "expense" ? "income" : "transfer";
    const fromAccount =
      origType === "transfer"
        ? orig.transfer_to_account_id
          ? String(orig.transfer_to_account_id)
          : null
        : orig.bank_account_id
          ? String(orig.bank_account_id)
          : null;
    const toAccount =
      origType === "transfer" && orig.bank_account_id
        ? String(orig.bank_account_id)
        : null;

    const baseDesc = (orig.description as string) || (orig.category_name as string) || "Movimento";
    const desc = `Estorno: ${baseDesc}`.slice(0, 400);
    const ref = ((orig.reference as string) || transactionId.slice(0, 8)).slice(0, 120);

    const { rows: inserted } = await client.query<Row>(
      `INSERT INTO transactions
        (organization_id, type, occurred_at, amount, category_id, bank_account_id, transfer_to_account_id,
         customer_id, vehicle_id, appointment_id, service_category, job_title,
         description, payment_method, reference, vat_amount, source_type, reversal_of_id, created_by)
       VALUES ($1,$2,NOW(),$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'manual',$16,$17) RETURNING id`,
      [
        organizationId,
        reversedType,
        num(orig.amount).toFixed(2),
        orig.category_id || null,
        fromAccount,
        toAccount,
        orig.customer_id || null,
        orig.vehicle_id || null,
        orig.appointment_id || null,
        (orig.service_category as string) || null,
        (orig.job_title as string) || null,
        desc,
        String(orig.payment_method ?? "bank_transfer"),
        ref,
        num(orig.vat_amount).toFixed(2),
        transactionId,
        profileId ?? null,
      ]
    );

    await client.query("COMMIT");
    return String(inserted[0].id);
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

export async function updateTransactionMetadata(
  organizationId: string,
  profileId: string | undefined,
  transactionId: string,
  input: TransactionMetadataUpdateInput
): Promise<void> {
  if (!isUuid(transactionId)) throw new Error("Movimento não encontrado.");
  const params: unknown[] = [transactionId, organizationId, profileId ?? null];
  const sets: string[] = [];
  const add = (column: string, value: unknown) => {
    params.push(value);
    sets.push(`${column} = $${params.length}`);
  };
  if ("description" in input) {
    add("description", String(input.description ?? "").trim().slice(0, 400) || null);
  }
  if ("reference" in input) {
    add("reference", String(input.reference ?? "").trim().slice(0, 120) || null);
  }
  if ("serviceCategory" in input) {
    add("service_category", String(input.serviceCategory ?? "").trim().slice(0, 120) || null);
  }
  if ("jobTitle" in input) {
    add("job_title", String(input.jobTitle ?? "").trim().slice(0, 200) || null);
  }
  if ("paymentMethod" in input) {
    const paymentMethod = input.paymentMethod ? String(input.paymentMethod) : "";
    if (paymentMethod.trim()) add("payment_method", paymentMethod.slice(0, 50));
  }
  const refFields: Array<[keyof TransactionMetadataUpdateInput, string]> = [
    ["categoryId", "category_id"],
    ["customerId", "customer_id"],
    ["vehicleId", "vehicle_id"],
    ["appointmentId", "appointment_id"],
  ];
  for (const [key, column] of refFields) {
    if (!(key in input)) continue;
    const value = input[key];
    if (value === null || value === undefined || value === "") {
      add(column, null);
    } else {
      if (!isUuid(String(value))) throw new Error("Referência inválida.");
      add(column, value);
    }
  }
  if (sets.length === 0) throw new Error("Nada para atualizar.");
  sets.push("updated_at = NOW()");
  sets.push("updated_by = $3");
  const { rows } = await getDb().query<Row>(
    `UPDATE transactions AS t
     SET ${sets.join(", ")}
     WHERE t.id = $1 AND t.organization_id = $2
       AND t.source_type = 'manual'
       AND t.reversal_of_id IS NULL
       AND NOT EXISTS (SELECT 1 FROM transactions rv
         WHERE rv.organization_id = t.organization_id AND rv.reversal_of_id = t.id)
     RETURNING t.id`,
    params
  );
  if (rows.length === 0) throw new Error("Movimento não editável.");
}

export async function listTransactions(
  organizationId: string,
  options?: {
    from?: string;
    to?: string;
    type?: Transaction["type"];
    limit?: number;
    offset?: number;
    includeVoided?: boolean;
  }
): Promise<Transaction[]> {
  const db = getDb();
  const requestedLimit = options?.limit ?? 500;
  const limit =
    Number.isInteger(requestedLimit) && requestedLimit > 0
      ? Math.min(requestedLimit, 2000)
      : 500;
  const requestedOffset = options?.offset ?? 0;
  const offset =
    Number.isInteger(requestedOffset) && requestedOffset > 0 ? requestedOffset : 0;
  const conditions = ["t.organization_id = $1"];
  const params: unknown[] = [organizationId];
  if (!options?.includeVoided) {
    conditions.push("t.reversal_of_id IS NULL");
    conditions.push(
      `NOT EXISTS (SELECT 1 FROM transactions rv
     WHERE rv.organization_id = t.organization_id AND rv.reversal_of_id = t.id)`
    );
  }
  if (options?.from) {
    params.push(options.from);
    conditions.push(`t.occurred_at >= $${params.length}`);
  }
  if (options?.to) {
    params.push(options.to);
    conditions.push(`t.occurred_at < ($${params.length}::timestamp + interval '1 day')`);
  }
  if (options?.type) {
    params.push(options.type);
    conditions.push(`t.type = $${params.length}`);
  }
  params.push(limit);
  params.push(offset);
  const { rows } = await db.query<Row>(
    `SELECT t.*,
       c.name AS category_name,
       b.name AS bank_account_name,
       tb.name AS transfer_to_account_name,
       cu.name AS customer_name,
       i.invoice_number AS source_label,
       EXISTS (SELECT 1 FROM transactions rv
         WHERE rv.organization_id = t.organization_id
           AND rv.reversal_of_id = t.id) AS is_reversed,
       CASE WHEN v.id IS NOT NULL
         THEN TRIM(CONCAT(COALESCE(v.make, ''), ' ', COALESCE(v.model, ''), ' (', COALESCE(v.plate_display, ''), ')'))
         ELSE NULL
       END AS vehicle_label
     FROM transactions t
     LEFT JOIN transaction_categories c ON c.id = t.category_id
       AND c.organization_id = t.organization_id
     LEFT JOIN bank_accounts b ON b.id = t.bank_account_id
       AND b.organization_id = t.organization_id
     LEFT JOIN bank_accounts tb ON tb.id = t.transfer_to_account_id
       AND tb.organization_id = t.organization_id
     LEFT JOIN customers cu ON cu.id = t.customer_id
       AND cu.organization_id = t.organization_id
     LEFT JOIN vehicles v ON v.id = t.vehicle_id
       AND v.organization_id = t.organization_id
     LEFT JOIN invoices i ON i.id = t.source_id
       AND i.organization_id = t.organization_id
       AND t.source_type = 'invoice_payment'
     WHERE ${conditions.join(" AND ")}
     ORDER BY t.occurred_at DESC, t.created_at DESC
     LIMIT $${params.length - 1}
     OFFSET $${params.length}`,
    params
  );
  return rows.map((r) => ({
    id: String(r.id),
    type: (r.type as Transaction["type"]) ?? "expense",
    occurredAt: iso(r.occurred_at),
    amount: num(r.amount),
    categoryId: r.category_id ? String(r.category_id) : undefined,
    categoryName: (r.category_name as string) ?? undefined,
    bankAccountId: r.bank_account_id ? String(r.bank_account_id) : undefined,
    bankAccountName: (r.bank_account_name as string) ?? undefined,
    transferToAccountId: r.transfer_to_account_id ? String(r.transfer_to_account_id) : undefined,
    transferToAccountName: (r.transfer_to_account_name as string) ?? undefined,
    customerId: r.customer_id ? String(r.customer_id) : undefined,
    customerName: (r.customer_name as string) ?? undefined,
    vehicleId: r.vehicle_id ? String(r.vehicle_id) : undefined,
    vehicleLabel: (r.vehicle_label as string) ?? undefined,
    appointmentId: r.appointment_id ? String(r.appointment_id) : undefined,
    serviceCategory: (r.service_category as string) ?? undefined,
    jobTitle: (r.job_title as string) ?? undefined,
    description: (r.description as string) ?? undefined,
    paymentMethod: String(r.payment_method ?? "bank_transfer"),
    reference: (r.reference as string) ?? undefined,
    vatAmount: num(r.vat_amount),
    sourceType: (r.source_type as Transaction["sourceType"]) ?? "manual",
    sourceId: r.source_id ? String(r.source_id) : undefined,
    sourceLabel: (r.source_label as string) ?? undefined,
    reversalOfId: r.reversal_of_id ? String(r.reversal_of_id) : undefined,
    isReversed: Boolean(r.is_reversed),
    recurringRuleId: r.recurring_rule_id ? String(r.recurring_rule_id) : undefined,
    periodKey: (r.period_key as string) ?? undefined,
    updatedAt: r.updated_at ? iso(r.updated_at) : undefined,
    updatedBy: r.updated_by ? String(r.updated_by) : undefined,
  }));
}

export async function listAppointmentIncomeTotals(
  organizationId: string
): Promise<Record<string, number>> {
  const { rows } = await getDb().query<Row>(
    `SELECT appointment_id,
       COALESCE(SUM(CASE WHEN type = 'income' THEN amount WHEN type = 'expense' THEN -amount ELSE 0 END), 0) AS net_amount
     FROM transactions
     WHERE organization_id = $1 AND appointment_id IS NOT NULL
     GROUP BY appointment_id`,
    [organizationId]
  );
  const out: Record<string, number> = {};
  for (const r of rows) {
    const total = roundMoney(num(r.net_amount));
    if (total > 0) {
      out[String(r.appointment_id)] = total;
    }
  }
  return out;
}

function monthKey(year: number, monthIndex: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
}

function periodDate(year: number, monthIndex: number, dayOfMonth: number): Date {
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, monthIndex, Math.min(dayOfMonth, lastDay), 12, 0, 0));
}

function periodDateKey(year: number, monthIndex: number, dayOfMonth: number): string {
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const day = Math.min(dayOfMonth, lastDay);
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function civilParts(value: string): { year: number; monthIndex: number } | null {
  const match = /^(\d{4})-(\d{2})-\d{2}/.exec(value);
  if (!match) return null;
  return { year: Number(match[1]), monthIndex: Number(match[2]) - 1 };
}

export async function countPendingRecurring(
  organizationId: string
): Promise<{ count: number; total: number }> {
  const db = getDb();
  const { rows: rules } = await db.query<Row>(
    `SELECT id, amount, frequency, day_of_month, starts_at, ends_at
     FROM recurring_rules
     WHERE organization_id = $1 AND active = TRUE`,
    [organizationId]
  );
  if (rules.length === 0) return { count: 0, total: 0 };

  const { rows: postedRows } = await db.query<Row>(
    `SELECT recurring_rule_id, period_key
     FROM transactions
     WHERE organization_id = $1 AND recurring_rule_id IS NOT NULL AND period_key IS NOT NULL`,
    [organizationId]
  );
  const posted = new Set(
    postedRows.map((r) => `${String(r.recurring_rule_id)}:${String(r.period_key)}`)
  );

  const todayKey = todayWorkshopDateKey();
  const [todayYear, todayMonth] = todayKey.split("-").map(Number);
  const currentIndex = todayYear * 12 + (todayMonth - 1);

  let count = 0;
  let total = 0;
  for (const rule of rules) {
    const start = civilParts(postgresDateKey(rule.starts_at));
    if (!start) continue;
    const end = rule.ends_at ? civilParts(postgresDateKey(rule.ends_at)) : null;
    const startIndex = start.year * 12 + start.monthIndex;
    const endIndex = end
      ? Math.min(currentIndex, end.year * 12 + end.monthIndex)
      : currentIndex;
    if (endIndex < startIndex) continue;

    const frequency = String(rule.frequency ?? "monthly");
    const step = frequency === "yearly" ? 12 : frequency === "quarterly" ? 3 : 1;
    const dayOfMonth = num(rule.day_of_month);
    const amount = num(rule.amount);

    for (let index = startIndex; index <= endIndex; index += step) {
      const year = Math.floor(index / 12);
      const monthIndex = index % 12;
      const dueKey = periodDateKey(year, monthIndex, dayOfMonth);
      if (dueKey > todayKey) continue;
      const key = monthKey(year, monthIndex);
      if (!posted.has(`${String(rule.id)}:${key}`)) {
        count += 1;
        total += amount;
      }
    }
  }
  return { count, total: roundMoney(total) };
}

export async function generateDueRecurring(organizationId: string): Promise<number> {
  const client = await getDb().connect();
  try {
    await client.query("BEGIN");
    const { rows: rules } = await client.query<Row>(
      `SELECT * FROM recurring_rules WHERE organization_id = $1 AND active = TRUE
       ORDER BY id`,
      [organizationId]
    );
    if (rules.length === 0) {
      await client.query("COMMIT");
      return 0;
    }

    const todayKey = todayWorkshopDateKey();
    const [todayYear, todayMonth] = todayKey.split("-").map(Number);
    const currentIndex = todayYear * 12 + (todayMonth - 1);

    let generated = 0;
  for (const rule of rules) {
    const start = civilParts(postgresDateKey(rule.starts_at));
    if (!start) continue;
    const end = rule.ends_at ? civilParts(postgresDateKey(rule.ends_at)) : null;
      const startIndex = start.year * 12 + start.monthIndex;
      const endIndex = end
        ? Math.min(currentIndex, end.year * 12 + end.monthIndex)
        : currentIndex;
      if (endIndex < startIndex) continue;

      const frequency = String(rule.frequency ?? "monthly");
      const step = frequency === "yearly" ? 12 : frequency === "quarterly" ? 3 : 1;
      const dayOfMonth = num(rule.day_of_month);
      const vatRate = num(rule.vat_rate);
      const amount = num(rule.amount);
      const vatAmount =
        vatRate > 0 ? roundMoney(amount - amount / (1 + vatRate / 100)) : 0;

      for (let index = startIndex; index <= endIndex; index += step) {
        const year = Math.floor(index / 12);
        const monthIndex = index % 12;
        const dueKey = periodDateKey(year, monthIndex, dayOfMonth);
        if (dueKey > todayKey) continue;
        const occurredAt = periodDate(year, monthIndex, dayOfMonth);
        const key = monthKey(year, monthIndex);
        const { rowCount } = await client.query(
          `INSERT INTO transactions
            (organization_id, type, occurred_at, amount, category_id, bank_account_id, description,
             payment_method, vat_amount, source_type, source_id, recurring_rule_id, period_key)
           SELECT $1, r.type, $2, r.amount, r.category_id, r.bank_account_id, r.name, 'bank_transfer', $5,
                  'recurring', r.id, r.id, $3::text
           FROM recurring_rules r WHERE r.id = $4 AND r.organization_id = $1
             AND NOT EXISTS (
               SELECT 1 FROM transactions t
               WHERE t.organization_id = $1 AND t.recurring_rule_id = r.id
                 AND t.period_key = $3::text
             )`,
          [organizationId, occurredAt, key, String(rule.id), vatAmount.toFixed(2)]
        );
        generated += rowCount ?? 0;
      }
    }
    await client.query("COMMIT");
    return generated;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

export async function getTreasurySummary(organizationId: string): Promise<TreasurySummary> {
  const db = getDb();

  const { rows: balanceRows } = await db.query<Row>(
    `SELECT
       (SELECT COALESCE(SUM(initial_balance), 0) FROM bank_accounts WHERE organization_id = $1 AND active) AS initial,
       (SELECT COALESCE(SUM(CASE WHEN type = 'income' THEN amount WHEN type = 'expense' THEN -amount ELSE 0 END), 0)
        FROM transactions WHERE organization_id = $1) AS movs`,
    [organizationId]
  );

  const { rows: monthRows } = await db.query<Row>(
    `SELECT
       COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
       COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS expense
     FROM transactions
     WHERE organization_id = $1
       AND occurred_at >= date_trunc('month', NOW() AT TIME ZONE 'Europe/Lisbon')
           AT TIME ZONE 'Europe/Lisbon'
       AND occurred_at < (date_trunc('month', NOW() AT TIME ZONE 'Europe/Lisbon') + interval '1 month')
           AT TIME ZONE 'Europe/Lisbon'`,
    [organizationId]
  );

  const { rows: recurringRows } = await db.query<Row>(
    `SELECT type, frequency, amount, vat_rate FROM recurring_rules
     WHERE organization_id = $1 AND active = TRUE
       AND starts_at <= (NOW() AT TIME ZONE 'Europe/Lisbon')::date
       AND (ends_at IS NULL OR ends_at >= (NOW() AT TIME ZONE 'Europe/Lisbon')::date)`,
    [organizationId]
  );
  let recurringExpense = 0;
  let recurringIncome = 0;
  let recurringExpenseNet = 0;
  for (const r of recurringRows) {
    const factor = r.frequency === "yearly" ? 1 / 12 : r.frequency === "quarterly" ? 1 / 3 : 1;
    const monthly = num(r.amount) * factor;
    if (r.type === "income") {
      recurringIncome += monthly;
    } else {
      recurringExpense += monthly;
      recurringExpenseNet += monthly / (1 + num(r.vat_rate) / 100);
    }
  }

  const { rows: billedRows } = await db.query<Row>(
    `SELECT COALESCE(SUM(subtotal), 0) AS billed_net
     FROM invoices
     WHERE organization_id = $1
       AND payment_status <> 'cancelled'
       AND issued_at >= date_trunc('month', NOW() AT TIME ZONE 'Europe/Lisbon')
           AT TIME ZONE 'Europe/Lisbon'
       AND issued_at < (date_trunc('month', NOW() AT TIME ZONE 'Europe/Lisbon') + interval '1 month')
           AT TIME ZONE 'Europe/Lisbon'`,
    [organizationId]
  );

  return {
    currentBalance: num(balanceRows[0].initial) + num(balanceRows[0].movs),
    monthIncome: num(monthRows[0].income),
    monthExpense: num(monthRows[0].expense),
    monthNet: num(monthRows[0].income) - num(monthRows[0].expense),
    monthBilledNet: roundMoney(num(billedRows[0].billed_net)),
    recurringMonthlyTotal: recurringExpense - recurringIncome,
    recurringMonthlyExpense: recurringExpense,
    recurringMonthlyExpenseNet: roundMoney(recurringExpenseNet),
  };
}

export async function getRemainingFixedCostsThisMonth(
  organizationId: string
): Promise<number> {
  const db = getDb();
  const { rows: rules } = await db.query<Row>(
    `SELECT id, amount, frequency, starts_at, ends_at
     FROM recurring_rules
     WHERE organization_id = $1 AND active = TRUE AND type = 'expense'`,
    [organizationId]
  );
  if (rules.length === 0) return 0;

  const { rows: postedRows } = await db.query<Row>(
    `SELECT recurring_rule_id, period_key
     FROM transactions
     WHERE organization_id = $1 AND recurring_rule_id IS NOT NULL AND period_key IS NOT NULL`,
    [organizationId]
  );

  return remainingFixedCostsThisMonth(
    rules.map((rule) => ({
      id: String(rule.id),
      amount: num(rule.amount),
      frequency: (rule.frequency as RecurringRule["frequency"]) ?? "monthly",
      startsAt: postgresDateKey(rule.starts_at),
      endsAt: rule.ends_at ? postgresDateKey(rule.ends_at) : null,
    })),
    postedRows.map((r) => `${String(r.recurring_rule_id)}:${String(r.period_key)}`)
  );
}

const MONTH_SHORT = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  month: "short",
});

export async function getTreasuryAnalytics(organizationId: string): Promise<TreasuryAnalytics> {
  const db = getDb();

  const todayKey = todayWorkshopDateKey();
  const [todayYear, todayMonth] = todayKey.split("-").map(Number);

  // Build last 6 month keys (oldest -> newest)
  const monthKeys: string[] = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const idx = todayYear * 12 + (todayMonth - 1) - offset;
    const y = Math.floor(idx / 12);
    const m = idx % 12;
    monthKeys.push(`${y}-${String(m + 1).padStart(2, "0")}`);
  }
  const sixMonthsStart = `${monthKeys[0]}-01`;

  const { rows: seriesRows } = await db.query<Row>(
    `SELECT
       to_char(occurred_at AT TIME ZONE 'Europe/Lisbon', 'YYYY-MM') AS mkey,
       COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
       COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS expense
     FROM transactions
     WHERE organization_id = $1
       AND type IN ('income', 'expense')
       AND occurred_at >= ($2::date AT TIME ZONE 'Europe/Lisbon')
     GROUP BY 1`,
    [organizationId, sixMonthsStart]
  );
  const byMonth = new Map(
    seriesRows.map((r) => [
      String(r.mkey),
      { income: num(r.income), expense: num(r.expense) },
    ])
  );
  const monthlySeries = monthKeys.map((key) => {
    const d = new Date(`${key}-15T12:00:00Z`);
    const label = Number.isNaN(d.getTime()) ? key : MONTH_SHORT.format(d);
    const found = byMonth.get(key);
    return {
      monthKey: key,
      label,
      income: found?.income ?? 0,
      expense: found?.expense ?? 0,
    };
  });

  // Expense by category in current month
  const { rows: catRows } = await db.query<Row>(
    `SELECT
       COALESCE(c.name, 'Sem categoria') AS category_name,
       COALESCE(SUM(t.amount), 0) AS total
     FROM transactions t
     LEFT JOIN transaction_categories c ON c.id = t.category_id
       AND c.organization_id = t.organization_id
     WHERE t.organization_id = $1
       AND t.type = 'expense'
       AND t.occurred_at >= date_trunc('month', NOW() AT TIME ZONE 'Europe/Lisbon')
           AT TIME ZONE 'Europe/Lisbon'
       AND t.occurred_at < (date_trunc('month', NOW() AT TIME ZONE 'Europe/Lisbon') + interval '1 month')
           AT TIME ZONE 'Europe/Lisbon'
     GROUP BY 1
     ORDER BY total DESC
     LIMIT 6`,
    [organizationId]
  );
  const expenseByCategory = catRows.map((r) => ({
    categoryName: String(r.category_name),
    total: num(r.total),
  }));

  // Current quarter VAT: output VAT from invoices vs deductible VAT from expense transactions
  const quarterIndex = Math.floor((todayMonth - 1) / 3) + 1;
  const quarterStartMonth = (quarterIndex - 1) * 3 + 1;
  const quarterStartKey = `${todayYear}-${String(quarterStartMonth).padStart(2, "0")}-01`;
  const nextQuarterYear = quarterIndex === 4 ? todayYear + 1 : todayYear;
  const nextQuarterMonth = quarterIndex === 4 ? 1 : quarterStartMonth + 3;
  const quarterEndKey = `${nextQuarterYear}-${String(nextQuarterMonth).padStart(2, "0")}-01`;

  const [{ rows: outVatRows }, { rows: inVatRows }] = await Promise.all([
    db.query<Row>(
      `SELECT COALESCE(SUM(vat_amount), 0) AS vat
       FROM invoices
       WHERE organization_id = $1
         AND payment_status <> 'cancelled'
         AND issued_at >= ($2::date AT TIME ZONE 'Europe/Lisbon')
         AND issued_at < ($3::date AT TIME ZONE 'Europe/Lisbon')`,
      [organizationId, quarterStartKey, quarterEndKey]
    ),
    db.query<Row>(
      `SELECT COALESCE(SUM(vat_amount), 0) AS vat
       FROM transactions
       WHERE organization_id = $1
         AND type = 'expense'
         AND occurred_at >= ($2::date AT TIME ZONE 'Europe/Lisbon')
         AND occurred_at < ($3::date AT TIME ZONE 'Europe/Lisbon')`,
      [organizationId, quarterStartKey, quarterEndKey]
    ),
  ]);
  const outputVat = roundMoney(num(outVatRows[0]?.vat));
  const deductibleVat = roundMoney(num(inVatRows[0]?.vat));

  // Pending recurring & remaining fixed costs for this month
  const pending = await countPendingRecurring(organizationId);
  const remainingFixedCostsThisMonth = await getRemainingFixedCostsThisMonth(organizationId);

  return {
    monthlySeries,
    expenseByCategory,
    quarterVat: {
      quarterLabel: `${quarterIndex}º Trimestre ${todayYear}`,
      outputVat,
      deductibleVat,
      netVat: roundMoney(outputVat - deductibleVat),
    },
    pendingRecurringCount: pending.count,
    pendingRecurringTotal: pending.total,
    remainingFixedCostsThisMonth,
  };
}
