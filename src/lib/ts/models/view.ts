export const DEFAULT_VIEW = 'home'

export const viewValidKeys = <const>[DEFAULT_VIEW, 'start', 'generator', 'openusage', 'qcm', 'groups', 'statistics', 'diaporama-settings', 'QCMCamShow']

type ViewValidKeysType = typeof viewValidKeys
export type View = ViewValidKeysType[number]

export function isView (obj: unknown): obj is View {
  if (obj == null || typeof obj !== 'string') return false
  return viewValidKeys.includes(obj as View)
}

export function isViews (obj: unknown[]): obj is View[] {
  if (obj == null || !Array.isArray(obj)) return false
  return obj.every(isView)
}
