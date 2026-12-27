export const normalizePhoneKey = (phone: string) =>
  phone.replace(/[^\d+]/gu, "").slice(0, 32);
