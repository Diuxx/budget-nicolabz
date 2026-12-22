export const REFERENCE_ICONS = [
  'house',
  'basket',
  'train',
  'headphones',
  'bolt',
  'heart',
  'globe',
  'receipt',
  'wallet',
  'briefcase-business',
  'folder',
  'sun',
  'shield-check',
  'building-2',
  'calendar',
  'laptop',
  'gift',
  'coffee',
  'arrow-right',
  'chart-pie',
];

export const fold = (value) =>
  value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');

export function usageCounts(data, income) {
  const counts = new Map();
  for (const period of data.periods) {
    for (const entry of income ? period.incomes : period.expenses) {
      const key = income ? entry.typeId : entry.categoryId;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return counts;
}
