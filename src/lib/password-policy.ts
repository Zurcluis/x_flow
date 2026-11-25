export const MIN_PASSWORD_LENGTH = 12;

const CHARACTER_CLASSES = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/];
const BLOCKED_PASSWORDS = new Set(["xflow-demo-2026"]);

export function validatePasswordStrength(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `A nova password tem de ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  }
  if (BLOCKED_PASSWORDS.has(password.trim().toLowerCase())) {
    return "Essa password é conhecida publicamente e não pode ser usada.";
  }
  const classes = CHARACTER_CLASSES.filter((pattern) => pattern.test(password)).length;
  if (classes < 3) {
    return "Usa pelo menos três tipos de caracteres: minúsculas, maiúsculas, números ou símbolos.";
  }
  return null;
}

export function validateNewPassword(
  currentPassword: string,
  newPassword: string,
  confirmPassword: string
): string | null {
  if (!currentPassword) {
    return "Introduz a password atual.";
  }
  const strengthError = validatePasswordStrength(newPassword);
  if (strengthError) {
    return strengthError;
  }
  if (newPassword !== confirmPassword) {
    return "A confirmação da nova password não coincide.";
  }
  if (newPassword === currentPassword) {
    return "A nova password tem de ser diferente da atual.";
  }
  return null;
}
