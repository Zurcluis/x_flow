"use server";

import { revalidatePath } from "next/cache";
import { assertFinancialAccess, requireAuth } from "@/server/auth";
import {
  createBankAccount,
  createCategory,
  createRecurringRule,
  createTransaction,
  deleteBankAccount,
  deleteRecurringRule,
  generateDueRecurring,
  listTransactions,
  reverseTransaction,
  setCategoryActive,
  toggleRecurringRule,
  updateBankAccount,
  updateBankAccountInitialBalance,
  updateCategory,
  updateRecurringRule,
  updateTransactionMetadata,
} from "@/server/treasury";
import { getInvoiceById } from "@/server/finance";
import { markInvoicePaid } from "@/server/deliveries";
import {
  isIsoDateTime,
  isMoneyAmount,
  isPositiveMoneyAmount,
  isUuid,
} from "@/domains/finance/validation";
import { MOVEMENTS_PAGE_SIZE } from "@/domains/finance/types";
import type {
  BankAccountCreateInput,
  BankAccountUpdateInput,
  InvoicePaymentInput,
  RecurringRuleCreateInput,
  RecurringRuleUpdateInput,
  Transaction,
  TransactionCategoryInput,
  TransactionCreateInput,
  TransactionMetadataUpdateInput,
} from "@/domains/finance/types";

export interface FinanceActionResult {
  ok: boolean;
  error?: string;
}

const PAYMENT_METHODS = new Set<string>([
  "bank_transfer",
  "mbway",
  "multibanco",
  "cash",
  "credit_30_days",
]);

function safeErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof Error)) return fallback;
  const message = error.message;
  if (/violat|duplicate key|relation|column|syntax|null value|invalid input/i.test(message)) {
    return fallback;
  }
  return message.length > 0 && message.length <= 240 ? message : fallback;
}

export async function createTransactionAction(
  input: TransactionCreateInput
): Promise<FinanceActionResult> {
  const auth = await requireAuth();
  try {
    assertFinancialAccess(auth);
    if (input.type !== "income" && input.type !== "expense" && input.type !== "transfer") {
      return { ok: false, error: "Tipo de movimento inválido." };
    }
    if (!isIsoDateTime(input.occurredAt)) {
      return { ok: false, error: "A data do movimento é inválida." };
    }
    if (!isPositiveMoneyAmount(input.amount)) {
      return { ok: false, error: "Introduz um valor superior a zero." };
    }
    if (input.vatAmount !== undefined && !isMoneyAmount(input.vatAmount)) {
      return { ok: false, error: "O IVA tem de ser um número igual ou superior a zero." };
    }
    await createTransaction(auth.organizationId, auth.profileId, input);
    revalidatePath("/finance");
    revalidatePath("/finance/movements");
    revalidatePath("/invoices");
    if (input.appointmentId) {
      revalidatePath("/calendar");
    }
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: safeErrorMessage(e, "Erro ao registar o movimento."),
    };
  }
}

export async function reverseTransactionAction(
  transactionId: string
): Promise<FinanceActionResult> {
  const auth = await requireAuth();
  try {
    assertFinancialAccess(auth);
    if (!isUuid(transactionId)) {
      return { ok: false, error: "Movimento não encontrado." };
    }
    await reverseTransaction(auth.organizationId, auth.profileId, transactionId);
    revalidatePath("/finance");
    revalidatePath("/finance/movements");
    revalidatePath("/calendar");
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: safeErrorMessage(e, "Erro ao estornar o movimento."),
    };
  }
}

export async function updateTransactionAction(
  transactionId: string,
  input: TransactionMetadataUpdateInput
): Promise<FinanceActionResult> {
  const auth = await requireAuth();
  try {
    assertFinancialAccess(auth);
    if (!isUuid(transactionId)) return { ok: false, error: "Movimento não encontrado." };
    if (input.paymentMethod && !PAYMENT_METHODS.has(input.paymentMethod)) {
      return { ok: false, error: "Método de pagamento inválido." };
    }
    await updateTransactionMetadata(auth.organizationId, auth.profileId, transactionId, input);
    revalidatePath("/finance");
    revalidatePath("/finance/movements");
    revalidatePath("/calendar");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: safeErrorMessage(e, "Erro ao atualizar o movimento.") };
  }
}

export async function createCategoryAction(
  input: TransactionCategoryInput
): Promise<FinanceActionResult> {
  const auth = await requireAuth();
  try {
    assertFinancialAccess(auth);
    await createCategory(auth.organizationId, input);
    revalidatePath("/finance");
    revalidatePath("/finance/movements");
    revalidatePath("/finance/recurring");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: safeErrorMessage(e, "Erro ao criar a categoria.") };
  }
}

export async function updateCategoryAction(
  categoryId: string,
  input: TransactionCategoryInput
): Promise<FinanceActionResult> {
  const auth = await requireAuth();
  try {
    assertFinancialAccess(auth);
    await updateCategory(auth.organizationId, categoryId, input);
    revalidatePath("/finance");
    revalidatePath("/finance/movements");
    revalidatePath("/finance/recurring");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: safeErrorMessage(e, "Erro ao atualizar a categoria.") };
  }
}

export async function setCategoryActiveAction(
  categoryId: string,
  active: boolean
): Promise<FinanceActionResult> {
  const auth = await requireAuth();
  try {
    assertFinancialAccess(auth);
    await setCategoryActive(auth.organizationId, categoryId, active);
    revalidatePath("/finance");
    revalidatePath("/finance/movements");
    revalidatePath("/finance/recurring");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: safeErrorMessage(e, "Erro ao atualizar a categoria.") };
  }
}

export async function updateBankAccountAction(
  accountId: string,
  input: BankAccountUpdateInput
): Promise<FinanceActionResult> {
  const auth = await requireAuth();
  try {
    assertFinancialAccess(auth);
    await updateBankAccount(auth.organizationId, accountId, input);
    revalidatePath("/finance");
    revalidatePath("/finance/movements");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: safeErrorMessage(e, "Erro ao atualizar a conta.") };
  }
}

export async function deleteBankAccountAction(
  accountId: string
): Promise<FinanceActionResult> {
  const auth = await requireAuth();
  try {
    assertFinancialAccess(auth);
    await deleteBankAccount(auth.organizationId, accountId);
    revalidatePath("/finance");
    revalidatePath("/finance/movements");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: safeErrorMessage(e, "Erro ao eliminar a conta.") };
  }
}

export async function updateBankAccountBalanceAction(
  accountId: string,
  initialBalance: number
): Promise<FinanceActionResult> {
  const auth = await requireAuth();
  try {
    assertFinancialAccess(auth);
    if (!isUuid(accountId)) {
      return { ok: false, error: "Conta não encontrada." };
    }
    if (!isMoneyAmount(initialBalance)) {
      return { ok: false, error: "O saldo inicial tem de ser igual ou superior a zero." };
    }
    await updateBankAccountInitialBalance(auth.organizationId, accountId, initialBalance);
    revalidatePath("/finance");
    revalidatePath("/finance/movements");
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: safeErrorMessage(e, "Erro ao atualizar o saldo inicial."),
    };
  }
}

export async function createBankAccountAction(
  input: BankAccountCreateInput
): Promise<FinanceActionResult> {
  const auth = await requireAuth();
  try {
    assertFinancialAccess(auth);
    await createBankAccount(auth.organizationId, input);
    revalidatePath("/finance");
    revalidatePath("/finance/movements");
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: safeErrorMessage(e, "Erro ao criar a conta."),
    };
  }
}

export async function createRecurringRuleAction(
  input: RecurringRuleCreateInput
): Promise<FinanceActionResult> {
  const auth = await requireAuth();
  try {
    assertFinancialAccess(auth);
    await createRecurringRule(auth.organizationId, input);
    revalidatePath("/finance");
    revalidatePath("/finance/recurring");
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: safeErrorMessage(e, "Erro ao criar a rubrica recorrente."),
    };
  }
}

export async function updateRecurringRuleAction(
  ruleId: string,
  input: RecurringRuleUpdateInput
): Promise<FinanceActionResult> {
  const auth = await requireAuth();
  try {
    assertFinancialAccess(auth);
    if (!isUuid(ruleId)) {
      return { ok: false, error: "Rubrica recorrente não encontrada." };
    }
    await updateRecurringRule(auth.organizationId, ruleId, input);
    revalidatePath("/finance");
    revalidatePath("/finance/recurring");
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: safeErrorMessage(e, "Erro ao atualizar a rubrica."),
    };
  }
}

export async function deleteRecurringRuleAction(
  ruleId: string
): Promise<FinanceActionResult> {
  const auth = await requireAuth();
  try {
    assertFinancialAccess(auth);
    if (!isUuid(ruleId)) {
      return { ok: false, error: "Rubrica recorrente não encontrada." };
    }
    await deleteRecurringRule(auth.organizationId, ruleId);
    revalidatePath("/finance");
    revalidatePath("/finance/recurring");
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: safeErrorMessage(e, "Erro ao eliminar a rubrica."),
    };
  }
}

export async function toggleRecurringRuleAction(
  ruleId: string,
  active: boolean
): Promise<FinanceActionResult> {
  const auth = await requireAuth();
  try {
    assertFinancialAccess(auth);
    if (!isUuid(ruleId)) {
      return { ok: false, error: "Rubrica recorrente não encontrada." };
    }
    await toggleRecurringRule(auth.organizationId, ruleId, active);
    revalidatePath("/finance");
    revalidatePath("/finance/recurring");
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: safeErrorMessage(e, "Erro ao atualizar a rubrica."),
    };
  }
}

export async function markInvoicePaidAction(
  invoiceId: string,
  payment?: InvoicePaymentInput
): Promise<FinanceActionResult> {
  const auth = await requireAuth();
  try {
    assertFinancialAccess(auth);
    if (!isUuid(invoiceId)) {
      return { ok: false, error: "Fatura não encontrada." };
    }
    if (payment) {
      if (!isIsoDateTime(payment.occurredAt)) {
        return { ok: false, error: "A data do pagamento é inválida." };
      }
      if (!PAYMENT_METHODS.has(payment.method)) {
        return { ok: false, error: "Método de pagamento inválido." };
      }
    }
    const invoice = await getInvoiceById(auth.organizationId, invoiceId);
    if (!invoice) {
      return { ok: false, error: "Fatura não encontrada." };
    }
    if (invoice.paymentStatus === "paid") {
      return { ok: false, error: "Esta fatura já está liquidada." };
    }
    if (invoice.paymentStatus === "cancelled") {
      return { ok: false, error: "Não é possível liquidar uma fatura anulada." };
    }
    const organizationId = auth.organizationId;
    await markInvoicePaid(organizationId, invoiceId, payment, auth.profileId);
    revalidatePath("/invoices");
    revalidatePath(`/invoices/${invoiceId}`);
    revalidatePath("/finance");
    revalidatePath("/finance/movements");
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: safeErrorMessage(e, "Erro ao registar o pagamento."),
    };
  }
}

export async function loadMoreMovementsAction(
  offset: number
): Promise<FinanceActionResult & { transactions?: Transaction[]; hasMore?: boolean }> {
  const auth = await requireAuth();
  try {
    assertFinancialAccess(auth);
    const safeOffset = Number.isInteger(offset) && offset > 0 ? offset : 0;
    const transactions = await listTransactions(auth.organizationId, {
      limit: MOVEMENTS_PAGE_SIZE,
      offset: safeOffset,
    });
    return { ok: true, transactions, hasMore: transactions.length === MOVEMENTS_PAGE_SIZE };
  } catch (e) {
    return { ok: false, error: safeErrorMessage(e, "Erro ao carregar movimentos.") };
  }
}

export async function generateRecurringAction(): Promise<
  FinanceActionResult & { generated?: number }
> {
  const auth = await requireAuth();
  try {
    assertFinancialAccess(auth);
    const generated = await generateDueRecurring(auth.organizationId);
    revalidatePath("/finance");
    revalidatePath("/finance/movements");
    return { ok: true, generated };
  } catch (e) {
    return {
      ok: false,
      error: safeErrorMessage(e, "Erro ao gerar rubricas recorrentes."),
    };
  }
}
