export const formatMoney = (kopecks: string | number | bigint) =>
  new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    maximumFractionDigits: 0,
  }).format(Number(kopecks) / 100);

export const formatCount = (value: number) =>
  new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(value);

export const formatDate = (value: string | null) => {
  if (!value) return "Без срока";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Без срока";
  return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short" }).format(date);
};

export const formatDateLong = (value: string | null) => {
  if (!value) return "Дата не указана";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Дата не указана";
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
};

export const getProjectBalanceKopecks = (project: {
  payments: { amountKopecks: string }[];
  expenses: { amountKopecks: string }[];
}) =>
  project.payments.reduce((sum, item) => sum + BigInt(item.amountKopecks), 0n) -
  project.expenses.reduce((sum, item) => sum + BigInt(item.amountKopecks), 0n);
