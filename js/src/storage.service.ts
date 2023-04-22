
export const storage = {
  isAvailable (): boolean {
    try {
      const x = '__storage_test__'
      localStorage.setItem(x, x)
      localStorage.removeItem(x)
      return true
    } catch (e) {
      return e instanceof DOMException && (
        // everything except Firefox
        e.code === 22 ||
                  // Firefox
                  e.code === 1014 ||
                  // test name field too, because code might not be present
                  // everything except Firefox
                  e.name === 'QuotaExceededError' ||
                  // Firefox
                  e.name === 'NS_ERROR_DOM_QUOTA_REACHED')
    }
  }
}
