const VALID_BR_DDDS = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19,
  21, 22, 24, 27, 28,
  31, 32, 33, 34, 35, 37, 38,
  41, 42, 43, 44, 45, 46, 47, 48, 49,
  51, 53, 54, 55,
  61, 62, 63, 64, 65, 66, 67, 68, 69,
  71, 73, 74, 75, 77, 79,
  81, 82, 83, 84, 85, 86, 87, 88, 89,
  91, 92, 93, 94, 95, 96, 97, 98, 99,
]);

export interface PhoneValidationResult {
  valid: boolean;
  normalized: string;
  formatted: string;
  error?: string;
}

export function validateBrazilianWhatsApp(raw: string): PhoneValidationResult {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("55") && digits.length >= 12) {
    digits = digits.slice(2);
  }

  if (digits.length !== 11) {
    return {
      valid: false,
      normalized: digits,
      formatted: raw,
      error: "Informe um WhatsApp válido com DDD + 9 + número (11 dígitos).",
    };
  }

  const ddd = Number(digits.slice(0, 2));
  if (!VALID_BR_DDDS.has(ddd)) {
    return {
      valid: false,
      normalized: digits,
      formatted: raw,
      error: "DDD brasileiro inválido. Verifique o código da sua região.",
    };
  }

  if (digits[2] !== "9") {
    return {
      valid: false,
      normalized: digits,
      formatted: raw,
      error: "Celular/WhatsApp brasileiro precisa começar com 9 após o DDD.",
    };
  }

  const subscriber = digits.slice(3); // 8 dígitos após o 9
  // Bloqueia sequências repetidas ou fictícias óbvias (ex: 99999-9999, 12345-6789)
  if (/^(\d)\1{7}$/.test(subscriber)) {
    return {
      valid: false,
      normalized: digits,
      formatted: raw,
      error: "Número fictício detectado. Informe seu WhatsApp real.",
    };
  }
  if (
    subscriber === "12345678" ||
    subscriber === "87654321" ||
    subscriber === "01234567" ||
    digits.slice(2) === "912345678" ||
    digits.slice(2) === "999999999" ||
    digits.slice(2) === "987654321"
  ) {
    return {
      valid: false,
      normalized: digits,
      formatted: raw,
      error: "Número fictício detectado. Informe seu WhatsApp real.",
    };
  }

  const formatted = `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  return {
    valid: true,
    normalized: `55${digits}`,
    formatted,
  };
}

export function maskBrazilianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}
