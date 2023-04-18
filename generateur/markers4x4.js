if (typeof padDigits === "undefined") {
    function padDigits(number, digits) {
        return Array(Math.max(digits - String(number).length + 1, 0)).join(0) + number;
    }
}
// 0 = noir
var markers_opts = [
    [0, 0, 1, 0],
    [0, 0, 1, 1],
    [1, 1, 1, 0],
    [1, 0, 1, 1]
];

function afficheList(){
    const value = document.querySelector("[name='withname']:checked").value;
    if(value === "no"){
        document.getElementById("importGroupList").classList.remove("hidden");
    } else {
        document.getElementById("importGroupList").classList.add("hidden");
        document.getElementById("classes").value = 0;
        users.classe = null
    }
    generate()
}

function afficheSelector(){
    const value = document.querySelector("[name='markers']:checked").value;
    const simple = document.getElementById("generateOne")
    const multi = document.getElementById("generateMulti")
    if(value === "no"){
        simple.classList.add("hidden")
        multi.classList.remove("hidden")
        generate()
    } else {
        simple.classList.remove("hidden")
        multi.classList.add("hidden")
        genereMarker()
    }
}

function makeMarker(id, width, height) {
    var canvas = document.createElement('canvas');
    canvas.pad = 80;
    canvas.height = height + canvas.pad * 2;
    canvas.width = width + canvas.pad * 2;
    return drawMarker(canvas, id);
}

function drawMarker(canvas, id) {
    var val = padDigits(Number(id).toString(4), 4);
    var rows = /(\d)(\d)(\d)(\d)/.exec(val).slice(1, 5);
    var ctx = canvas.getContext('2d');
    var pad = canvas.pad || 80;
    var sw = (canvas.width - (pad * 2)) / 6;
    var sh = (canvas.height - (pad * 2)) / 6;

    ctx.beginPath();
    ctx.fillStyle = 'white';
    ctx.strokeStyle = 'white';
    ctx.rect(0, 0, canvas.height, canvas.width);
    ctx.stroke();
    ctx.fill();
    var blancs = 0;
    for (var h = 0; h < 6; h++) {
        for (var w = 0; w < 6; w++) {
            ctx.beginPath();
            if (w === 0 || h === 0 || h === 5 || w === 5) {
                ctx.fillStyle = 'black';
                ctx.strokeStyle = 'black';
            } else if (markers_opts[rows[h - 1]][w - 1] === 0) {
                ctx.fillStyle = 'black';
                ctx.strokeStyle = 'black';
            } else {
                ctx.fillStyle = 'white';
                ctx.strokeStyle = 'white';
                blancs++;
            }
            ctx.rect(w * sw + canvas.pad, h * sh + canvas.pad, sw, sh);
            ctx.stroke();
            ctx.fill();
        }
    }
    return [canvas, blancs];
}

var p4 = {
    106: 1,
    107: 2,
    110: 3,
    111: 4,
    122: 5,
    123: 6,
    126: 7,
    127: 8,
    154: 9,
    155: 10,
    158: 11,
    159: 12,
    166: 13,
    167: 14,
    169: 15,
    142: 16,
    171: 17,
    173: 18,
    174: 19,
    175: 20,
    182: 21,
    183: 22,
    185: 23,
    186: 24,
    187: 25,
    189: 26,
    190: 27,
    191: 28,
    218: 29,
    219: 30,
    222: 31,
    223: 32,
    230: 33,
    231: 34,
    233: 35,
    234: 36,
    235: 37,
    237: 38,
    238: 39,
    239: 40,
    246: 41,
    247: 42,
    249: 43,
    250: 44,
    251: 45,
    254: 46,
    43: 47,
    46: 48,
    47: 49,
    58: 50,
    59: 51,
    62: 52,
    91: 53,
    94: 54,
    102: 55,
    103: 56,
    105: 57,
    109: 58,
    118: 59,
    121: 60,
    42: 61,
    63: 62,
    90: 63,
    95: 64,
    119: 65,
    125: 66,
    138: 67,
    139: 68,
    217: 69,
    143: 70,
    150: 71,
    151: 72,
    153: 73,
    157: 74,
    162: 75,
    163: 76,
    165: 77,
    168: 78,
    172: 79,
    178: 80,
    179: 81,
    181: 82,
    184: 83,
    188: 84,
    202: 85,
    203: 86,
    206: 87,
    207: 88,
    214: 89,
    215: 90
};
let correspondances = {},
    lettersColor = '#E0E0E0';
/**
 * Mise à zéro des données
 */
document.querySelector("[name='withname']").checked = true;
document.querySelector("[name='markers']").checked = true;
let eltColor = document.getElementById("colorsetter");
eltColor.value = lettersColor;
let setColor = function (value) {
    lettersColor = value;
    if(document.querySelector("[name='markers'][value='no']").checked){
        generate()
    } else {
        genereMarker()
    }
}
// inversion des correspondances.
for (let i in p4) {
    correspondances[p4[i]] = i;
}
/**
 * Génère plusieurs marqueurs de vote
 */
generate = function () {
    if(!document.querySelector("[name='markers'][value='no']").checked){
        genereMarker()
        return
    }
    var pngcont = document.getElementById("png-container");
    while (pngcont.firstChild) {
        pngcont.removeChild(pngcont.firstChild);
    }
    for (let i in correspondances) {
        if (i >= Number(document.getElementById("minid").value) && i <= Number(document.getElementById("maxid").value))
            genereMarker(i, true);
    }
};

majBornes = function (value) {
    document.getElementById("mid").value = 1
    document.getElementById("minid").value = 1
    document.getElementById("maxid").value = value
}

var users = {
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

function genereMarker(id, letsgo) {
    document.getElementById("listeeleves").innerHTML = "";
    let selectedOption = document.getElementById("classes").value;
    users.classe = null;
    if(selectedOption !== 0){
        users.classe = users.college[selectedOption]
    }
    if (id === undefined)
        id = Number(document.getElementById("mid").value);
    if (Number(id) > 90 || Number(id) <= 0) {
        alert('Numéro non valide, il faut un nombre entre 1 et 90');
        return false;
    }
    var tid = correspondances[id];
    var width = 600,
        height = 600;
    [canvas, blancs] = makeMarker(tid, width, height);
    var ctx = canvas.getContext('2d');
    // style of the letters A, B, C and D
    ctx.fillStyle = lettersColor;
    ctx.save();
    var lettres = ["A", "B", "C", "D"];
    let positionIndice = Math.floor(Math.random() * 4);
    for (let i = 0; i < 4; i++) {
        ctx.textAlign = "center";
        ctx.font = "bold 38px sans-serif";
        ctx.fillText(lettres[i], canvas.width / 2, 65);
        if (i === positionIndice) {
            ctx.textAlign = "end";
            ctx.fillText(id, 670, 65);
        }
        if (i === ((positionIndice + 1) % 4) && users.classe) {
            let user = users.classe[id];
            if (user) user = user.slice(0, 20)
            else user = ""
            ctx.textAlign = "end";
            ctx.font = "bold 20px sans-serif";
            ctx.fillText(user, 670, 65);
        }
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate(Math.PI / 2);
        ctx.translate(-canvas.width / 2, -canvas.height / 2);
    }
    ctx.restore();
    document.getElementById("markercanvas").innerHTML = canvas;
    var img = document.createElement("IMG");
    img.src = canvas.toDataURL("image/png");
    var pngcont = document.getElementById("png-container");
    if (letsgo !== undefined) {
        pngcont.appendChild(img);
        pngcont.innerHTML += '<DIV STYLE="page-break-before:always"></DIV>';
    } else {
        while (pngcont.firstChild) {
            pngcont.removeChild(pngcont.firstChild);
        }
        pngcont.appendChild(img);
    }
}