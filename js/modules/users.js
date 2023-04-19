const users = {
    // supprMode : false ou true, selon que l'on est en mode suppression des utilisateurs par clic ou non
    supprMode: false,
    absents: {},
    college: {},
    classe: null,
    eleves: {},
    /*
     * importe les données dans la variable college
     * @param (String) liste : une chaine de type tableur obetnue par copier/coller
     */
    import: function (liste) {
        users.classe = null;
        var withClasses = false;
        var nomsClasses = [];
        var compteurIds = 1;
        var lines = liste.split(/[\r\n]+/g); // pour que ça marche à partir de fichiers créés avec des systèmes différents de Windows.
        users.college.uploaded = {
            effectif: 0
        };
        for (var i = 0; i < lines.length; i++) {
            if (lines[i].trim() === "")
                continue; // ligne vide
            var text = lines[i].split("\t");
            if (text.length === 3) { // 3e colonne = classe
                withClasses = true;
                if (nomsClasses.indexOf(text[2].trim()) < 0) {
                    nomsClasses.push(text[2].trim());
                    users.college[text[2].trim()] = {};
                    users.college[text[2].trim()].effectif = 0;
                }
                users.college[text[2].trim()][text[0].trim()] = text[1].trim();
                users.college[text[2].trim()].effectif++;
            } else if (text.length === 1) {
                //on imagine une liste de noms sans numéro
                users.college.uploaded[compteurIds++] = text[0].trim();
                users.college.uploaded.effectif++;
            } else {
                // les numéros sont fournis
                users.college.uploaded[text[0].trim()] = text[1].trim();
                users.college.uploaded.effectif++;
            }
        }
        if (withClasses) {
            // suppression des classes qui ne sont pas dans la liste des classes chargées
            // notamment uploaded
            for (var classe in users.college) {
                if (nomsClasses.indexOf(classe) < 0) {
                    delete users.college[classe];
                }
            }
            /*if (utils.storageAvailable('localStorage')) { // on stocke les données localement pour les retrouver à la prochaine ouverture de page
                localStorage.college = JSON.stringify(users.college);
            }*/
        }
        users.peuplerSelectClasses("new");
    },
    /*
     * Création du select des groupes d'utilisateurs
     * @param (String) action : "new" -> charge les classes qui ne sont pas celles par défaut
     *                          "basic" -> charge les classes par défaut
     */
    peuplerSelectClasses: function (action) {
        document.getElementById("classes").classList.remove('hidden');
        var message = "";
        if (action === "new")
            message = "Import des groupes "; //QCMCam.lang[lang]['messages']['importgroups']+"<ul>";
        var x = document.getElementById("classes"),
            option, nomClasse;
        var opts = x.getElementsByTagName('option');
        // on vide le select
        while (opts[0]) {
            x.removeChild(opts[0]);
        }
        let opt = document.createElement("option");
        opt.value = 0;
        opt.text = "Sélectionner la classe pour attribuer les noms";
        x.add(opt);
        // on remplit avec les noms de classes
        for (nomClasse in users.college) {
            if ((action === "new" || action === "fromMemory") || (action === "basic" && nomClasse !== "uploaded")) {
                option = document.createElement("option");
                option.text = nomClasse;
                option.value = nomClasse;
                x.add(option);
                message += "<li>" + nomClasse + "</li>";
            }
        }
        // on prévient que l'opération est terminée.
        if (action === "new") {
            message += "</ul>";
            document.getElementById("listeeleves").innerHTML = message;
            //utils.afficheAccueil(false);
        }
    },
    /*
     * charge le fichier donné en paramètre du champ input (event)
     */
    openFile: function (event) {
        // le fichier est un txt avec lignes au format Numero\tNom[\tclasse] ou Nom seul
        var input = event.target;
        var reader = new FileReader();
        reader.onload = function () {
            users.import(reader.result);
            if(users.college.uploaded !== undefined){
                majBornes(users.college.uploaded.effectif);
                generate();
            }
        };
        reader.readAsText(input.files[0]);
    }
}
export default users