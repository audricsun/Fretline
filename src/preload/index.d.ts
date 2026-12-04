import type { GuitarCoachApi } from '../shared/types'

declare global {
  interface Window {
    api: GuitarCoachApi
  }
}

export {}
