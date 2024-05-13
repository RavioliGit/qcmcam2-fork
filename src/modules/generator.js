import utils from './services/utils.js';
import Group from './models/group.js';
import storage from './services/storage.js';
import { correspondances, generateMarker, changeMarkers } from './services/marker.js';
let lettersColor = '#E0E0E0';
let groups;
let markersIdType = 'p4';
async function start () {if (storage.isAvailable()) {
    const result = await storage.db.get('store_settings', 'markertype');
    if (result !== undefined && markersIdType !== result.data) {
        markersIdType = result.data;
        if (markersIdType === 'p4')
            document.getElementById('model0').checked = true;
        else if (markersIdType === 'p3')
            document.getElementById('model1').checked = true;
        else if (markersIdType === 'p4n')
            document.getElementById('model2').checked = true;
        // on récupère le type de carte
        changeMarkers(result.data);
    }
    else {
        // on enregistre le type de carte
        setMarkersType(String(markersIdType));
    }
}
}
start()
getGroupFromStorageIfAny();
initializeForms();
addInteractionsToDom();
checkURLIfPrintOneUser();
function setMarkersType(type) {
    if (type === undefined)
        return;
    if (type === '')
        return;
    markersIdType = type;
    changeMarkers(type);
    if (storage.isAvailable()) {
        storage.db.put('store_settings', 'markertype', type);
    }
}
function getGroupFromStorageIfAny() {
    if (storage.isAvailable()) {
        storage.db.get('store_data', 'QCMCamGroups')
            .then((item) => {
            groups = Group.remake(item.data);
            populateGroupsSelect('fromMemory');
        })
            .catch(() => {
            console.log('Pas de groupes');
        });
    }
}
/**
 * Populate the HTMLSelectElement 'classes' with the groups found in storage (fromMemory), uploaded (new) or default (basic)
 * @param action 'basic' | 'new' | 'fromMemory'
 */
function populateGroupsSelect(action) {
    let log = importationStartMessage(action);
    const classesSelectElement = document.getElementById('classes');
    if (classesSelectElement !== null) {
        emptyGroupsSelectElement();
        addFirstOptionAsTitle(classesSelectElement);
        log += populateWithGroupsOptions(classesSelectElement, action);
        if (action === 'new')
            displayLog(log);
    }
}
function importationStartMessage(action) {
    if (action === 'new') {
        return 'Import des groupes ';
    }
    else if (action === 'fromMemory') {
        return 'Récupération des groupes en mémoire ';
    }
    else {
        return '';
    }
}
function emptyGroupsSelectElement() {
    const classesSelectElement = document.getElementById('classes');
    if (classesSelectElement !== null) {
        classesSelectElement.classList.remove('hidden');
        const classesOptionsElements = classesSelectElement.getElementsByTagName('option');
        while (classesOptionsElements[0] !== null && typeof classesOptionsElements[0] === 'object') {
            classesSelectElement.removeChild(classesOptionsElements[0]);
        }
    }
}
function addFirstOptionAsTitle(classesSelectElement) {
    const optionElement = document.createElement('option');
    optionElement.value = '0';
    optionElement.text = 'Sélectionner la classe pour attribuer les noms';
    classesSelectElement.add(optionElement);
}
function populateWithGroupsOptions(classesSelectElement, action) {
    let log = '';
    if (groups !== undefined) {
        for (const group of groups) {
            if ((action === 'new' || action === 'fromMemory') || (action === 'basic' && group.name !== 'uploaded')) {
                const option = document.createElement('option');
                option.text = group.name;
                option.value = group.name;
                classesSelectElement.add(option);
                log += '<li>' + group.name + '</li>';
            }
        }
    }
    return log;
}
function displayLog(log) {
    const logDiv = document.getElementById('log');
    if (logDiv !== null)
        logDiv.innerHTML = log + '</ul>';
}
function initializeForms() {
    const withname = document.querySelector("[name='withname']");
    if (withname !== null)
        withname.checked = true;
    const markersInputElement = document.querySelector("[name='markers']");
    if (markersInputElement !== null)
        markersInputElement.checked = true;
    const markersperpage = document.querySelector("[name='markersperpage']");
    if (markersperpage !== null)
        markersperpage.checked = true;
    const eltColor = utils.DOM.getById('colorsetter');
    if (eltColor !== null) {
        eltColor.value = lettersColor;
    }
}
function addInteractionsToDom() {
    // buttons groups import
    utils.DOM.addAction('wnyes', 'input', () => { displayList(); });
    utils.DOM.addAction('wnno', 'input', () => { displayList(); });
    // buttons simple/range of markers
    utils.DOM.addAction('myes', 'input', () => {
        var _a;
        (_a = utils.DOM.getById('mppyes')) === null || _a === void 0 ? void 0 : _a.click();
        displaySelector();
    });
    utils.DOM.addAction('mno', 'input', () => { displaySelector(); });
    // buttons size of markers
    utils.DOM.addAction('mppyes', 'input', () => {
        setPrintFormat();
    });
    utils.DOM.addAction('mppno', 'input', () => {
        var _a;
        (_a = utils.DOM.getById('mno')) === null || _a === void 0 ? void 0 : _a.click();
        setPrintFormat();
    });
    // color setter
    const colorsetter = utils.DOM.getById('colorsetter');
    if (colorsetter !== null)
        colorsetter.onchange = (evt) => { if (evt.target !== null)
            setLettersColor(evt.target.value); };
    // input of simple marker ID
    utils.DOM.addAction('mid', 'input', () => { generateMarker(groups, lettersColor, Number(utils.forms.getValue('mid'))); });
    // inputs of range markers ID
    utils.DOM.addAction('minid', 'input', () => { generateRange(); });
    utils.DOM.addAction('maxid', 'input', () => { generateRange(); });
    // input file import
    const file = utils.DOM.getById('file');
    if (file !== null)
        file.onchange = (event) => { openFile(event); };
    // select group
    utils.DOM.addAction('classes', 'input', () => {
        if (utils.forms.getRadioValue('markers') === 'no') {
            generateRange();
        }
        else {
            generateMarker(groups, lettersColor, Number(utils.forms.getValue('mid')));
        }
    });
    // change markersType
    utils.DOM.addAction('model0', 'click', () => { changeMarkers('p4'); setMarkersType('p4'); generateRange(); });
    utils.DOM.addAction('model1', 'click', () => { changeMarkers('p3'); setMarkersType('p3'); generateRange(); });
    utils.DOM.addAction('model2', 'click', () => { changeMarkers('p4n'); setMarkersType('p4n'); generateRange(); });
}
function checkURLIfPrintOneUser() {
    const urlParams = new URL(window.location.toLocaleString()).searchParams;
    const id = urlParams.get('id');
    const name = urlParams.get('name');
    if (id !== null && name !== null) {
        const instantGroup = new Group('instant');
        instantGroup.addStudent(name, '', Number(id));
        generateMarker([instantGroup], lettersColor, Number(id), false, true);
    }
    else {
        generateRange();
    }
}
function displayList() {
    const withname = document.querySelector("[name='withname']:checked");
    let value = '';
    if (withname !== null)
        value = withname.value;
    const importGroupList = utils.DOM.getById('importGroupList');
    if (importGroupList !== null) {
        if (value === 'no') {
            importGroupList.classList.remove('hidden');
        }
        else {
            importGroupList.classList.add('hidden');
            const classes = utils.DOM.getById('classes');
            if (classes !== null)
                classes.value = '0';
        }
    }
    generateRange();
}
function displaySelector() {
    const value = utils.forms.getRadioValue('markers');
    const simple = utils.DOM.getById('generateOne');
    const multi = utils.DOM.getById('generateMulti');
    if (simple !== null && multi !== null) {
        if (value === 'no') {
            simple.classList.add('hidden');
            multi.classList.remove('hidden');
            generateRange();
        }
        else {
            simple.classList.remove('hidden');
            multi.classList.add('hidden');
            generateMarker(groups, lettersColor, Number(utils.forms.getValue('mid')));
        }
    }
}
function setPrintFormat() {
    const pngContainer = utils.DOM.getById('png-container');
    if (pngContainer !== null) {
        if (utils.forms.getRadioValue('markersperpage') === 'one') {
            pngContainer.classList.remove('twoPerPage');
            document.querySelectorAll('#png-container div:nth-of-type(odd)').forEach(el => {
                el.style.pageBreakBefore = 'always';
            });
        }
        else {
            pngContainer.classList.add('twoPerPage');
            document.querySelectorAll('#png-container div:nth-of-type(odd)').forEach(el => {
                el.style.pageBreakBefore = 'auto';
            });
        }
    }
}
function setLettersColor(HTMLHexColor) {
    lettersColor = HTMLHexColor;
    generateRange();
}
function generateRange() {
    if (utils.forms.getRadioValue('markers') !== 'no') {
        generateMarker(groups, lettersColor, Number(utils.forms.getValue('mid')));
        return;
    }
    const pngcont = document.getElementById('png-container');
    if (pngcont !== null) {
        while (pngcont.firstChild !== null) {
            pngcont.removeChild(pngcont.firstChild);
        }
    }
    const minElem = document.getElementById('minid');
    const maxElem = document.getElementById('maxid');
    if ((minElem !== null) && (maxElem !== null)) {
        const min = minElem.value;
        const max = maxElem.value;
        for (const i in correspondances) {
            const NumberI = Number(i);
            if (NumberI >= min && NumberI <= max) {
                generateMarker(groups, lettersColor, NumberI, true);
            }
        }
    }
}
function openFile(event) {
    // le fichier est un txt avec lignes au format Numero\tNom[\tclasse] ou Nom seul
    if (event.target !== null) {
        const input = event.target;
        const reader = new FileReader();
        reader.onload = function () {
            if (typeof reader.result === 'string') {
                const result = Group.import(reader.result, []);
                if (result[1]) {
                    groups = result[0];
                    populateGroupsSelect('new');
                    if (storage.isAvailable()) {
                        storage.db.put('store_data', { uid: 'QCMCamGroups', data: result });
                    }
                }
                if (groups[0].name !== 'uploaded') {
                    updateMinMax(groups[0].size);
                    generateRange();
                }
            }
        };
        if (input.files !== null) {
            const file = input.files[0];
            reader.readAsText(file);
        }
    }
}
function updateMinMax(max) {
    document.getElementById('minid').value = '1';
    document.getElementById('mid').value = String(max);
    document.getElementById('maxid').value = String(max);
}
