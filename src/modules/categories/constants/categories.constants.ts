export const CATEGORY_VALUES = [
  'manutencao',
  'limpeza',
  'seguranca',
  'infraestrutura',
  'hidraulica',
  'eletrica',
  'outros',
] as const;

export type CategoryValue = (typeof CATEGORY_VALUES)[number];

export const CATEGORY_LABELS: Record<CategoryValue, string> = {
  manutencao: 'Manutenção',
  limpeza: 'Limpeza',
  seguranca: 'Segurança',
  infraestrutura: 'Infraestrutura',
  hidraulica: 'Hidráulica',
  eletrica: 'Elétrica',
  outros: 'Outros',
};

export const CATEGORIES = CATEGORY_VALUES.map((value) => ({
  value,
  label: CATEGORY_LABELS[value],
}));

export function isCategoryValue(value: string): value is CategoryValue {
  return (CATEGORY_VALUES as readonly string[]).includes(value);
}

export function getCategoryLabel(value: string): string {
  return isCategoryValue(value) ? CATEGORY_LABELS[value] : value;
}
