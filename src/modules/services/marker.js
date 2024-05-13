import Group from '../models/group.js';
import utils from './utils.js';
export const markerOptions = {
    p4: [
        [0, 0, 1, 0],
        [0, 0, 1, 1],
        [1, 1, 1, 0],
        [1, 0, 1, 1]
    ],
    p3: [
        [0, 1, 0],
        [0, 0, 1],
        [1, 1, 0],
        [1, 1, 1]
    ],
    p4n: [
        [0, 0, 1, 0],
        [0, 1, 0, 1],
        [1, 1, 1, 0],
        [1, 1, 1, 1]
    ]
};
let jeu = 'p4';
let jeuDeMarqueurs = markerOptions[jeu];
export function generateMarker(groups, lettersColor, markerId = undefined, pageBreak = false, forceGroup = false) {
    emptyLog();
    markerId = formatMarkerId(markerId);
    if (markerId === 0)
        return false;
    const canvas = makeMarker(markerId);
    addLettersAndStudentsNames(canvas, markerId, lettersColor, groups, forceGroup);
    appendPNG(canvas, pageBreak);
    return true;
}
export function changeMarkers(jeuDeMarqueursId = 'p4') {
    jeu = jeuDeMarqueursId;
    jeuDeMarqueurs = markerOptions[jeuDeMarqueursId];
    correspondances = getCorrespondances();
    return true;
}
function emptyLog() {
    const logDiv = document.getElementById('log');
    if (logDiv !== null)
        logDiv.innerHTML = '';
}
function formatMarkerId(markerId) {
    const mid = document.getElementById('mid');
    const lenOfGame = utils.object.getLength(associations[jeu]);
    if (typeof markerId !== 'number')
        return 0;
    if (markerId === undefined && mid !== null)
        markerId = Number(mid.value);
    if (Number(markerId) > lenOfGame || Number(markerId) <= 0) {
        // todo : à revoir en fonction du max du modèle choisi
        alert('Numéro non valide, il faut un nombre entre 1 et ' + String(lenOfGame));
        return 0;
    }
    else {
        return markerId;
    }
}
/**
 *
 * @param {Integer} markerId Id of the marker
 * @param {Integer} width width in px of the marker
 * @param {Integer} height height in px of the marker
 * @returns
 */
function makeMarker(markerId) {
    markerId = correspondances[markerId];
    const width = 600;
    const height = 600;
    const canvas = document.createElement('canvas');
    canvas.dataset.pad = '80';
    canvas.height = height + Number(canvas.dataset.pad) * 2;
    canvas.width = width + Number(canvas.dataset.pad) * 2;
    let codeLength = 4;
    if (jeu === 'p3')
        codeLength = 3;
    const val = padDigits(Number(markerId).toString(4), codeLength);
    let search = /(\d)(\d)(\d)(\d)/.exec(val);
    if (jeu === 'p3')
        search = /(\d)(\d)(\d)/.exec(val);
    let rows;
    let endSlice = 5;
    if (jeu === 'p3')
        endSlice = 4;
    if (search !== null)
        rows = search.slice(1, endSlice);
    const ctx = canvas.getContext('2d');
    const pad = Number(canvas.dataset.pad);
    let parts = 6;
    if (jeu === 'p3')
        parts = 5;
    const sw = (canvas.width - (pad * 2)) / parts;
    const sh = (canvas.height - (pad * 2)) / parts;
    if (ctx !== null && rows !== undefined) {
        ctx.beginPath();
        ctx.fillStyle = 'white';
        ctx.strokeStyle = 'white';
        ctx.rect(0, 0, canvas.height, canvas.width);
        ctx.stroke();
        ctx.fill();
        for (let h = 0; h < parts; h++) {
            for (let w = 0; w < parts; w++) {
                ctx.beginPath();
                if (w === 0 || h === 0 || h === endSlice || w === endSlice) {
                    ctx.fillStyle = 'black';
                    ctx.strokeStyle = 'black';
                }
                else if (jeuDeMarqueurs[Number(rows[h - 1])][w - 1] === 0) {
                    ctx.fillStyle = 'black';
                    ctx.strokeStyle = 'black';
                }
                else {
                    ctx.fillStyle = 'white';
                    ctx.strokeStyle = 'white';
                }
                ctx.rect(w * sw + Number(canvas.dataset.pad), h * sh + Number(canvas.dataset.pad), sw, sh);
                ctx.stroke();
                ctx.fill();
            }
        }
    }
    return canvas;
}
function padDigits(number, digits) {
    return Array(Math.max(digits - String(number).length + 1, 0)).join('0') + number;
}
function addLettersAndStudentsNames(canvas, markerId, lettersColor, groups, forceGroup = false) {
    let group;
    if (forceGroup)
        group = groups[0];
    else
        group = getSelectedGroup(groups);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = lettersColor;
    ctx.save();
    const lettres = ['A', 'B', 'C', 'D'];
    const positionIndice = Math.floor(Math.random() * 4);
    for (let i = 0; i < 4; i++) {
        ctx.textAlign = 'center';
        ctx.font = 'bold 38px sans-serif';
        ctx.fillText(lettres[i], canvas.width / 2, 65);
        if (i === positionIndice) {
            ctx.textAlign = 'end';
            ctx.fillText(String(markerId), 670, 65);
        }
        if (i === ((positionIndice + 1) % 4) && (group !== undefined)) {
            const user = group.getStudentById(markerId);
            if (user !== undefined) {
                const userName = (user.firstname + ' ' + user.name).trim().slice(0, 20);
                ctx.textAlign = 'end';
                ctx.font = 'bold 20px sans-serif';
                ctx.fillText(userName, 670, 65);
            }
        }
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate(Math.PI / 2);
        ctx.translate(-canvas.width / 2, -canvas.height / 2);
    }
    ctx.restore();
}
function getSelectedGroup(groups) {
    const selectedOption = utils.forms.getValue('classes');
    if (selectedOption !== null && selectedOption !== undefined && selectedOption !== '0') {
        return Group.getGroupByName(selectedOption, groups);
    }
}
function appendPNG(canvas, pageBreak) {
    const img = document.createElement('IMG');
    img.src = canvas.toDataURL('image/png');
    const pngContainer = document.getElementById('png-container');
    if (pngContainer !== null) {
        if (pageBreak) {
            pngContainer.appendChild(img);
            pngContainer.innerHTML += '<DIV STYLE="page-break-before:always"></DIV>';
        }
        else {
            while (pngContainer.firstChild !== null) {
                pngContainer.removeChild(pngContainer.firstChild);
            }
            pngContainer.appendChild(img);
        }
    }
}
/**
 * List of id generated by markerOptions minimizing the ink required for printing
 */
export const associations = {
    p4: {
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
        215: 90,
        38: 91,
        221: 92,
        226: 93,
        227: 94,
        229: 95,
        232: 96,
        236: 97,
        242: 98,
        243: 99,
        245: 100,
        248: 101,
        252: 102,
        78: 103,
        98: 104,
        99: 105,
        108: 106,
        114: 107,
        115: 108,
        120: 109,
        135: 110,
        137: 111,
        141: 112,
        146: 113,
        147: 114,
        152: 115,
        156: 116,
        164: 117,
        177: 118,
        180: 119,
        198: 120,
        205: 121,
        211: 122,
        216: 123,
        220: 124,
        228: 125
    },
    // new list after long search
    p4n: {
        239: 1,
        251: 2,
        175: 3,
        190: 4,
        223: 5,
        235: 6,
        247: 7,
        250: 8,
        111: 9,
        123: 10,
        126: 11,
        159: 12,
        171: 13,
        183: 14,
        189: 15,
        207: 16,
        219: 17,
        222: 18,
        231: 19,
        234: 20,
        237: 21,
        243: 22,
        246: 23,
        249: 24,
        47: 25,
        59: 26,
        62: 27,
        95: 28,
        107: 29,
        122: 30,
        125: 31,
        143: 32,
        155: 33,
        158: 34,
        167: 35,
        170: 36,
        173: 37,
        179: 38,
        182: 39,
        188: 40,
        203: 41,
        206: 42,
        215: 43,
        218: 44,
        227: 45,
        230: 46,
        233: 47,
        236: 48,
        242: 49,
        245: 50,
        248: 51,
        31: 52,
        43: 53,
        46: 54,
        55: 55,
        61: 56,
        79: 57,
        91: 58,
        94: 59,
        103: 60,
        106: 61,
        109: 62,
        115: 63,
        121: 64,
        124: 65,
        139: 66,
        142: 67,
        151: 68,
        154: 69,
        163: 70,
        166: 71,
        169: 72,
        178: 73,
        181: 74,
        184: 75,
        199: 76,
        202: 77,
        205: 78,
        211: 79,
        214: 80,
        217: 81,
        220: 82,
        226: 83,
        229: 84,
        232: 85,
        241: 86,
        244: 87,
        15: 88,
        27: 89,
        30: 90,
        39: 91,
        42: 92,
        45: 93,
        54: 94,
        57: 95,
        60: 96,
        75: 97,
        78: 98,
        87: 99,
        90: 100,
        99: 101,
        102: 102,
        105: 103,
        108: 104,
        114: 105,
        120: 106,
        135: 107,
        138: 108,
        141: 109,
        147: 110,
        150: 111,
        153: 112,
        156: 113,
        162: 114,
        165: 115,
        168: 116,
        177: 117,
        180: 118,
        195: 119,
        198: 120,
        201: 121,
        210: 122,
        213: 123,
        216: 124,
        225: 125,
        228: 126,
        240: 127,
        11: 128,
        14: 129,
        23: 130,
        26: 131,
        29: 132,
        35: 133,
        38: 134,
        41: 135,
        44: 136,
        50: 137,
        53: 138,
        56: 139,
        71: 140,
        74: 141,
        77: 142,
        83: 143,
        86: 144,
        89: 145,
        92: 146,
        98: 147,
        101: 148,
        104: 149,
        113: 150,
        116: 151,
        131: 152,
        134: 153,
        137: 154,
        140: 155,
        146: 156,
        149: 157,
        152: 158,
        161: 159,
        164: 160,
        176: 161,
        194: 162,
        197: 163,
        200: 164,
        209: 165,
        212: 166,
        224: 167
    },
    // for little groups (<=37 members)
    p3: {
        59: 1,
        55: 2,
        11: 3,
        27: 4,
        30: 5,
        35: 6,
        39: 7,
        42: 8,
        45: 9,
        50: 10,
        54: 11,
        56: 12,
        57: 13,
        7: 14,
        10: 15,
        13: 16,
        19: 17,
        28: 18,
        34: 19,
        38: 20,
        40: 21,
        49: 22,
        52: 23,
        2: 24,
        6: 25,
        8: 26,
        18: 27,
        32: 28,
        33: 29,
        36: 30,
        1: 31,
        4: 32,
        5: 33,
        16: 34,
        17: 35,
        20: 36,
        21: 37
    }
};
/**
 * inversion of p4 correspondances
 * @returns correspondances
 */
function getCorrespondances() {
    const correspondances = {};
    for (const i in associations[jeu]) {
        correspondances[associations[jeu][i]] = Number(i);
    }
    return correspondances;
}
export let correspondances = getCorrespondances();
