export const DEFAULT_VIEW = 'home'
export const viewValidKeys = <const>[DEFAULT_VIEW, 'qcm', 'groups', 'stats', 'start', 'QCMCamShow', 'marker', 'generator', 'diaporama-settings', 'openusage']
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

export const qcmActionValidKeys = <const>['select', 'edit']
type QcmActionValidKeysType = typeof qcmActionValidKeys
export type QcmAction = QcmActionValidKeysType[number]
export function isQcmAction (obj: unknown): obj is QcmAction {
  if (obj == null || typeof obj !== 'string') return false
  return qcmActionValidKeys.includes(obj as QcmAction)
}
export function isQcmActions (obj: unknown[]): obj is QcmAction[] {
  if (obj == null || !Array.isArray(obj)) return false
  return obj.every(isQcmAction)
}

export const markersActionValidKeys = <const>['download', 'generate']
type MarkersActionValidKeysType = typeof markersActionValidKeys
export type MarkersAction = MarkersActionValidKeysType[number]
export function isMarkerAction (obj: unknown): obj is MarkersAction {
  if (obj == null || typeof obj !== 'string') return false
  return markersActionValidKeys.includes(obj as MarkersAction)
}
export function isMarkerActions (obj: unknown[]): obj is QcmAction[] {
  if (obj == null || !Array.isArray(obj)) return false
  return obj.every(isMarkerAction)
}

const actionValidKeys = ['', ...qcmActionValidKeys, ...markersActionValidKeys]
export type Action = '' | QcmAction | MarkersAction
export function isAction (obj: unknown): obj is Action {
  if (obj == null || typeof obj !== 'string') return false
  return actionValidKeys.includes(obj as Action)
}
export function isActions (obj: unknown[]): obj is Action[] {
  if (obj == null || !Array.isArray(obj)) return false
  return obj.every(isAction)
}
