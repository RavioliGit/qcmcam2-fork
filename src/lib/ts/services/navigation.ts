import type { View } from '../models/navigation'
import { currentAction, currentView } from './store'

export function goToView (mouseEvent: MouseEvent, destinationView: View): void {
  if (!isRegularClick(mouseEvent)) {
    return // to allow right clicks and opening in new tabs
  }
  // mouseEvent.preventDefault()
  currentView.set(destinationView)
  currentAction.set('')
  window.history.pushState({}, '', `?view=${destinationView}`)
}

export function isRegularClick (mouseEvent: MouseEvent): boolean {
  return mouseEvent.button === 0 && !mouseEvent.ctrlKey && !mouseEvent.metaKey
}
