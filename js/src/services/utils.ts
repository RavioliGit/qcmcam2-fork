const utils = {
  text: {
    decodeHtmlEntity (str: string): string {
      str = str.replace(/&amp;/g, '&')
      str = str.replace(/&lt;/g, '<')
      return str.replace(/&gt;/g, '>')
    }
  },
  forms: {
    /**
         *
         * @param {String} name name of the radio button
         * @returns input checked value | null
         */
    getRadioValue: function (name: string) {
      const domEl: HTMLInputElement | null = document.querySelector("input[type='radio'][name='" + name + "']:checked")
      if (domEl !== null) {
        return domEl.value
      } else {
        return null
      }
    },
    /**
         * Check if an element is an input and return his value
         * @param {String} id of the element
         * @returns value of the element or null
         */
    getValue: function (id: string) {
      const domEl = document.getElementById(id) as HTMLInputElement
      if (domEl !== null) {
        const localname: string = domEl.localName.toLowerCase()
        if ([ 'select', 'input', 'textarea', 'option', 'datalist' ].includes(localname)) { return domEl.value }
      } else {
        return null
      }
    },
    setValue: function (id: string, value: string): void {
      const domElement = document.getElementById(id) as HTMLInputElement
      if (domElement !== null) domElement.value = value
    }
  },
  DOM: {
    /**
         * Return DOM element selected by his id
         * @param {String} id of the element
         * @returns element or null
         */
    getById: function (id: string) {
      const domEl = document.getElementById(id)
      if (domEl !== null) {
        return domEl
      } else {
        return null
      }
    },
    class: function (id: string, className: string) {
      const domElement = document.getElementById(id)
      if (domElement !== null) domElement.className = className
    },
    addClass: function (id: string, className: string) {
      const domElement = document.getElementById(id)
      if (domElement !== null) domElement.classList.add(className)
    },
    removeClass: function (id: string, className: string) {
      const domElement = document.getElementById(id)
      if (domElement !== null) domElement.classList.remove(className)
    },
    text: function (id: string, content: string) {
      const domElement = document.getElementById(id)
      if (domElement !== null) domElement.innerText = content
    },
    addAction: function (id: string, action: 'click' | 'input', fonction: () => void): void {
      const objet = this.getById(id)
      if (objet !== null) {
        objet.addEventListener(action, fonction)
      }
    },
    createImage (options?: createElementOptions): HTMLImageElement {
      return this.create('img', options) as HTMLImageElement
    },
    create: function (type: createElementType, options?: createElementOptions): createElementReturned {
      switch (type) {
        case 'img': {
          const image = document.createElement(type)
          if (options !== undefined) {
            if (options.src !== undefined) image.src = options.src
            if (options.class !== undefined) image.className = options.class
            if (options.title !== undefined) image.title = options.title
            if (options.alt !== undefined) image.alt = options.alt
          }
          return image
        }
        case 'a': {
          const anchor = document.createElement(type)
          if (options !== undefined) {
            if (options.class !== undefined) anchor.className = options.class
            if (options.href !== undefined) anchor.href = options.href
            if (options.text !== undefined) anchor.innerText = options.text
          }
          return anchor
        }
        case 'i': {
          const italic = document.createElement(type)
          if (options !== undefined) {
            if (options.class !== undefined) italic.className = options.class
          }
          return italic
        }
        case 'li':
        case 'ol':
        case 'ul':{
          const listElem = document.createElement(type)
          if (options !== undefined) {
            if (options.class !== undefined) listElem.className = options.class
            if (options.text !== undefined) listElem.innerText = options.text
          }
          return listElem
        }
        case 'article':
        case 'header':
        case 'div': {
          const div = document.createElement(type)
          if (options !== undefined) {
            if (options.text !== undefined) div.innerText = options.text
            if (options.class !== undefined) div.className = options.class
            if (options.id !== undefined) div.id = options.id
          }
          return div
        }
        case 'span': {
          const span = document.createElement(type)
          if (options !== undefined) {
            if (options.class !== undefined) span.className = options.class
            if (options.text !== undefined) span.innerText = options.text
          }
          return span
        }
        case 'h1':
        case 'h2':
        case 'h3':
        case 'h4':
        case 'h5': {
          const title = document.createElement(type)
          if (options !== undefined) {
            if (options.class !== undefined) title.className = options.class
            if (options.text !== undefined) title.innerText = options.text
          }
          return title
        }
        case 'button': {
          const button = document.createElement(type)
          if (options !== undefined) {
            if (options.class !== undefined) button.className = options.class
            if (options.text !== undefined) button.innerText = options.text
            if (options.title !== undefined) button.title = options.title
            if (options.value !== undefined) button.value = options.value
            if (options.id !== undefined) button.id = options.id
          }
          return button
        }
        default:
          return document.createElement(type)
      }
    }
  }
}
export default utils

interface createElementOptions {
  'value'?: string
  'class'?: string
  'src'?: string
  'text'?: string
  'href'?: string
  'title'?: string
  'alt'?: string
  'id'?: string
}
type createElementType = 'a' | 'img' | 'div' | 'span' | 'i' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'header' | 'button' | 'ul' | 'ol' | 'li' | 'article'
type createElementReturned = HTMLAnchorElement | HTMLImageElement | HTMLTitleElement | HTMLSpanElement | HTMLDivElement | HTMLButtonElement | HTMLOListElement | HTMLUListElement | HTMLLIElement
