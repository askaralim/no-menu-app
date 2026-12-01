export function groupReportDrinks<T extends {
  light_id: string
  beer_style?: string | null
  style_key?: string | null
}>(drinks: T[]): {
  all: T[]
  filters: { id: string; zh: string; en: string; drinks: T[] }[]
}
