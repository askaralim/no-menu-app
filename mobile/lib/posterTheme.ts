import type { DraftDrink } from './taplistOwnerApi'

export type PosterTheme = 'dark' | 'light'

export type PosterPalette = {
  dark: boolean
  background: string
  card: string
  cardBorder: string
  hairline: string
  text: string
  style: string
  muted: string
  faint: string
  price: string
  description: string
  artworkPlaceholder: string
  artworkBorder: string
  badgeBg: string
  badgeBorder: string
  badgeText: string
  sold: string
  releaseAccent: string
  releaseBg: string
  releaseBorder: string
  qrFrameBorder: string
}

export function posterPalette(theme: PosterTheme): PosterPalette {
  if (theme === 'light') {
    return {
      dark: false,
      background: '#FFFFFF',
      card: '#FAF9F6',
      cardBorder: '#E8E4DC',
      hairline: '#E6E2DA',
      text: '#171612',
      style: '#9E6A1E',
      muted: '#635C52',
      faint: '#857D71',
      price: '#8F6020',
      description: '#4E4942',
      artworkPlaceholder: '#EFECE6',
      artworkBorder: 'rgba(23,22,18,0.09)',
      badgeBg: 'rgba(23,22,18,0.86)',
      badgeBorder: 'rgba(255,255,255,0.24)',
      badgeText: '#FAF9F6',
      sold: '#9B9489',
      releaseAccent: '#A9442B',
      releaseBg: 'rgba(169,68,43,0.08)',
      releaseBorder: 'rgba(169,68,43,0.24)',
      qrFrameBorder: '#E6E2DA',
    }
  }
  return {
    dark: true,
    background: '#0D0D0D',
    card: '#141311',
    cardBorder: 'rgba(245,241,230,0.08)',
    hairline: 'rgba(245,241,230,0.10)',
    text: '#F5F1E8',
    style: '#D6B069',
    muted: '#A8A093',
    faint: '#7C7467',
    price: '#C8A05E',
    description: '#BDB5A8',
    artworkPlaceholder: '#1C1A17',
    artworkBorder: 'rgba(245,241,230,0.08)',
    badgeBg: 'rgba(10,10,10,0.84)',
    badgeBorder: 'rgba(245,241,230,0.28)',
    badgeText: '#F5F1E8',
    sold: '#706A62',
    releaseAccent: '#D6B069',
    releaseBg: 'rgba(214,176,105,0.14)',
    releaseBorder: 'rgba(214,176,105,0.34)',
    qrFrameBorder: 'transparent',
  }
}

export const POSTER_STATUS_LABELS: Record<DraftDrink['public_status'], string> = {
  new: '上新',
  available: '在售',
  low: '少量',
  sold_out: '售罄',
  coming_soon: '即将上新',
}

export function posterStatusStyle(status: DraftDrink['public_status'], palette: PosterPalette) {
  if (palette.dark) {
    switch (status) {
      case 'new':
        return { text: '#D9B66F', bg: 'rgba(181,132,52,0.16)', border: 'rgba(217,182,111,0.36)' }
      case 'low':
        return { text: '#D8A06B', bg: 'rgba(168,104,52,0.16)', border: 'rgba(216,160,107,0.36)' }
      case 'coming_soon':
        return { text: '#9BB0C7', bg: 'rgba(83,107,134,0.18)', border: 'rgba(155,176,199,0.36)' }
      case 'sold_out':
        return { text: '#918B84', bg: 'rgba(112,106,98,0.14)', border: 'rgba(145,139,132,0.28)' }
      default:
        return { text: '#9FC4A8', bg: 'rgba(82,128,94,0.16)', border: 'rgba(126,170,137,0.32)' }
    }
  }
  switch (status) {
    case 'new':
      return { text: '#8A5B15', bg: '#F5ECD9', border: '#D7B67D' }
    case 'low':
      return { text: '#8A5529', bg: '#F6E9DE', border: '#D5A780' }
    case 'coming_soon':
      return { text: '#4A6580', bg: '#E9EFF5', border: '#A5BACD' }
    case 'sold_out':
      return { text: '#77716A', bg: '#EFECE8', border: '#C9C3BA' }
    default:
      return { text: '#426B4C', bg: '#E7F0E8', border: '#9AB8A0' }
  }
}
