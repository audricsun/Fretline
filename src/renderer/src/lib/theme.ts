export type ThemeName = 'classical' | 'modern' | 'midnight' | 'rosewood' | 'forest' | 'noir'

export const DEFAULT_THEME: ThemeName = 'noir'

export const THEME_LABELS: Record<ThemeName, string> = {
  classical: 'Classical',
  modern: 'Modern',
  midnight: 'Midnight',
  rosewood: 'Rosewood',
  forest: 'Forest',
  noir: 'Noir'
}

export const THEME_NAMES: ThemeName[] = [
  'classical',
  'modern',
  'midnight',
  'rosewood',
  'forest',
  'noir'
]
