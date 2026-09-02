import type { MaterialApi } from './index'

declare global {
  interface Window {
    api: MaterialApi
  }
}

export {}
