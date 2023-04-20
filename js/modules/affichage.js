export { affichage as default };
const affichage = {
    showTab: function (id) {
        if (id === undefined)
            return;
        // hide all tabs
        document.querySelectorAll(".tab").forEach(el => {
            el.classList.add("w3-hide");
        });
        let elem = document.getElementById(id);
        if (elem)
            elem.classList.remove("w3-hide");
    }
};
