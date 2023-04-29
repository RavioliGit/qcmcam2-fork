
export const storage = {
  isAvailable (): boolean {
    try {
      const x = '__storage_test__'
      this.set(x, x)
      this.delete(x)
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
  },
  get (key: storageFileNAme) {
    const obj = localStorage.getItem(key)
    if (obj !== null) return JSON.parse(obj)
  },
  set (key: string, objet: any) {
    localStorage.setItem(key, JSON.stringify(objet))
  },
  delete (key: string) {
    localStorage.removeItem(key)
  },
  session: {
    get (key: sessionValueName) {
      const value = sessionStorage.getItem(key)
      if (value !== null) return value
    },
    set (key: string, value: string) {
      sessionStorage.setItem(key, value)
    }
  }
}

type storageFileNAme = 'QCMCamQcms' | 'QCMCamGroups' | 'QCMCamlatestSelectedGroup' | 'QCMCamlatestSelectedQCM'
type sessionValueName = string
export default storage
