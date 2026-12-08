export const MIN_PASSWORD_LENGTH = 15;
export const MAX_PASSWORD_LENGTH = 128;

export function getNewPasswordLengthError(password: string) {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Пароль слишком короткий. Нужно не менее ${MIN_PASSWORD_LENGTH} символов.`;
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return `Пароль слишком длинный. Допускается не более ${MAX_PASSWORD_LENGTH} символов.`;
  }
  return null;
}

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string) {
  return email.length <= 254 &&
    /^(?:[a-z0-9_'+-]+\.)*[a-z0-9_'+-]*[a-z0-9_+-]@(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$/.test(email);
}
