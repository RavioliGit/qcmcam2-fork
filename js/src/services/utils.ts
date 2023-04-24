type HTMLprop = 'value' | 'className' | ' innerHTML'
const utils = {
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
    html: function (id: string, content: string) {
      const domElement = document.getElementById(id)
      if (domElement !== null) domElement.innerHTML = content
    },
    addAction: function (id: string, action: string, fonction: () => void): void {
      const objet = this.getById(id)
      if (objet !== null) {
        objet.addEventListener(action, fonction)
      }
    }/* ,
    createElement: function (type: string, options: Record<HTMLprop, string>): HTMLElement {
      const element = document.createElement(type)
      for (const option in options) {
        try { element[option] = options[option] } catch (err) { console.log(err) }
      }
      return element
    }*/
  }
}
export default utils
