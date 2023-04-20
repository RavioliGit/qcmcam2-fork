const utils = {
    forms: {
        /**
         *
         * @param {String} name name of the radio button
         * @returns input checked value | null
         */
        getRadioValue: function (name) {
            let domEl = document.querySelector("input[type='radio'][name='" + name + "']:checked");
            if (domEl) {
                return domEl.value;
            }
            else {
                return null;
            }
        },
        /**
         * Check if an element is an input and return his value
         * @param {String} id of the element
         * @returns value of the element or null
         */
        getValue: function (id) {
            let domEl = document.getElementById(id);
            if (domEl) {
                let localname = domEl.localName.toLowerCase();
                if (["select", "input", "textarea", "option", "datalist"].indexOf(localname) > -1)
                    return domEl.value;
            }
            else {
                return null;
            }
        }
    },
    DOM: {
        /**
         * Return DOM element selected by his id
         * @param {String} id of the element
         * @returns element or null
         */
        getById: function (id) {
            let domEl = document.getElementById(id);
            if (domEl) {
                return domEl;
            }
            else {
                return null;
            }
        }
    }
};
export default utils;
