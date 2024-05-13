import utils from './services/utils.js';
// import language from './services/language.js'
import Student from './models/student.js';
import Group from './models/group.js';
import Qcm from './models/qcm.js';
// import type Answer from './models/answer.js'
import storage from './services/storage.js';
import camera from './services/camera.js';
import detection from './services/markerdetection.js';
import Votes from './models/votes.js';
// @ts-expect-error fichier hors compilation
//import katex from '../../public/js/libs/katex/katex.min.js';
let currentQcm;
let currentQcm2;
let currentQuestionIndex = 1;
let currentQuestionIndex2 = 1;
let currentQuestions;
let currentQuestions2;
let votes;
let votes2;
let dectectionWithCamera = false;
let currentGroup;
let currentGroup2;
let goodAnswers = [];
let qcmChoice = [];
const textToQuestionWidthFactor = 27.302;
let tictoc = null;
const display = {
    inlineEditors: [],
    cameraInterface(diapo) {
        if (diapo.camera === 'local') {
            utils.DOM.removeClass('videotest', 'is-hidden');
        }
    },
    showTab: function (id) {
        if (id === undefined)
            return;
        // hide all tabs
        document.querySelectorAll('.tab').forEach(el => {
            el.classList.add('is-hidden');
        });
        const elem = document.getElementById(id);
        if (elem !== null)
            elem.classList.remove('is-hidden');
    },
    showModal: function (id) {
        utils.DOM.addClass(id, 'is-active');
    },
    showQuestionTab: function (id) {
        let other = 'form';
        if (id === 'form')
            other = 'markdown';
        utils.DOM.addClass('modal-tab-' + other, 'is-hidden');
        utils.DOM.removeClass('btn-tab-' + other, 'is-active');
        utils.DOM.addClass('btn-tab-' + id, 'is-active');
        utils.DOM.removeClass('modal-tab-' + id, 'is-hidden');
    },
    hideModal: function (domEl) {
        if (domEl !== null) {
            domEl.classList.remove('is-active');
            if (domEl.id === 'qm-diaporama-selection') {
                this.hideQCMCamShow();
            }
        }
    },
    GroupList(groups) {
        if (groups.length > 0) {
            const dom = utils.DOM.getById('groups-list');
            if (dom !== null)
                dom.innerHTML = '';
            for (const group of groups) {
                const li = utils.DOM.create('li');
                const anchor = utils.DOM.createAnchor({ text: group.name });
                anchor.dataset.id = group.name;
                anchor.onclick = () => {
                    storage.db.put('store_data', { uid: 'QCMCamlatestSelectedGroup', data: group.name });
                    display.GroupStudentsList(group.name, groups);
                    this.unActiveGroupList();
                    anchor.classList.add('is-active');
                };
                li.appendChild(anchor);
                if (dom !== null)
                    dom.appendChild(li);
            }
        }
    },
    unActiveGroupList() {
        document.querySelectorAll('#groups-list.menu-list > li > a').forEach(el => { el.classList.remove('is-active'); });
    },
    resetGroupStudentsList() {
        const div = utils.DOM.getById('students-list');
        if (div !== null) {
            div.innerHTML = `<div class="py-6 is-size-3 has-text-grey-light has-text-weight-bold">
      <i class="ri-arrow-left-s-line"></i> Sélectionner un groupe pour voir/éditer ses éléments
    </div>`;
        }
    },
    GroupStudentsList(id, groups) {
        if (id !== undefined) {
            const dom = utils.DOM.getById('students-list');
            let students = [];
            const group = Group.getGroupByName(id, groups);
            if (group !== undefined) {
                students = group.students;
                if (dom !== null) {
                    dom.innerHTML = '';
                    const groupNameH4 = document.createElement('h4');
                    groupNameH4.className = 'title has-background-grey-lighter p-3';
                    groupNameH4.innerText = 'Groupe "';
                    const groupNameContent = utils.DOM.create('span', { id: 'group-name-content', text: group.name });
                    let groupNameValue = group.name;
                    groupNameH4.appendChild(groupNameContent);
                    groupNameH4.appendChild(document.createTextNode('"'));
                    const divStudentsGroupCommands = utils.DOM.create('div', { id: 'students-list-commands' });
                    const btnAddStudent = utils.DOM.createButton({ class: 'button', id: 'btn-add-student', html: '<img src="./images/plus-circle-1427-svgrepo-com.svg" style="height:1.5em">', title: 'Ajouter un participant' });
                    divStudentsGroupCommands.appendChild(btnAddStudent);
                    const btnEditGroupName = utils.DOM.createButton({ class: 'button is-info', id: 'btn-edit-group-name', html: '<i class="ri-edit-line"></i>' });
                    divStudentsGroupCommands.appendChild(btnEditGroupName);
                    const btnValidateGroupName = utils.DOM.createButton({ class: 'button is-success is-hidden is-light', id: 'btn-validate-edit-group-name', html: '<i class="ri-checkbox-circle-line"></i>' });
                    divStudentsGroupCommands.appendChild(btnValidateGroupName);
                    const btnCancelGroupName = utils.DOM.createButton({ class: 'button is-danger is-hidden is-light', id: 'btn-cancel-edit-group-name', html: '<i class="ri-close-circle-line"></i>' });
                    divStudentsGroupCommands.appendChild(btnCancelGroupName);
                    const btnDeleteGroup = utils.DOM.createButton({ class: 'button is-danger', id: 'btn-group-delete', html: '<i class="ri-delete-bin-line"></i>' });
                    divStudentsGroupCommands.appendChild(btnDeleteGroup);
                    btnAddStudent.onclick = () => {
                        this.editNewStudent(dom, group, groups);
                    };
                    btnEditGroupName.onclick = () => {
                        btnValidateGroupName.classList.remove('is-hidden');
                        btnCancelGroupName.classList.remove('is-hidden');
                        btnEditGroupName.classList.add('is-hidden');
                        groupNameContent.contentEditable = 'true';
                        groupNameContent.classList.add('editable');
                    };
                    btnValidateGroupName.onclick = () => {
                        const groupsNames = [];
                        for (const agroup of groups) {
                            groupsNames.push(agroup.name);
                        }
                        if (groupNameContent.textContent !== '' && groupNameContent.textContent !== null) {
                            if (groupNameContent.textContent === groupNameValue) {
                                return;
                            }
                            else if (groupsNames.includes(groupNameContent.textContent)) {
                                alert('Nom de groupe déjà utilisé !');
                                return;
                            }
                            else {
                                group.name = groupNameContent.textContent;
                                // mise à jour de la valeur dans les noms de groupes des élèves.
                                for (const aGroup of groups) {
                                    for (const aStudent of aGroup.students) {
                                        for (const [index, value] of aStudent.groups.entries()) {
                                            if (value === groupNameValue)
                                                aStudent.groups[index] = group.name;
                                        }
                                    }
                                }
                                groupNameValue = group.name;
                                if (storage.isAvailable()) {
                                    storage.db.put('store_data', { uid: 'QCMCamGroups', data: groups });
                                    this.GroupList(groups);
                                    this.GroupStudentsList(group.name, groups);
                                }
                            }
                        }
                        else {
                            alert('Pas de nom défini');
                            return;
                        }
                        btnValidateGroupName.classList.add('is-hidden');
                        btnCancelGroupName.classList.add('is-hidden');
                        btnEditGroupName.classList.remove('is-hidden');
                        groupNameContent.contentEditable = 'false';
                        groupNameContent.classList.remove('editable');
                    };
                    btnCancelGroupName.onclick = () => {
                        btnValidateGroupName.classList.add('is-hidden');
                        btnCancelGroupName.classList.add('is-hidden');
                        btnEditGroupName.classList.remove('is-hidden');
                        groupNameContent.contentEditable = 'false';
                        groupNameContent.classList.remove('editable');
                    };
                    btnDeleteGroup.onclick = () => {
                        if (confirm('Vous êtes sur le point de supprimer le groupe ' + group.name + '\nConfirmez-vous ?')) {
                            for (const [index, group] of groups.entries()) {
                                if (group.name === id) {
                                    groups.splice(index, 1);
                                    if (storage.isAvailable()) {
                                        storage.db.put('store_data', { uid: 'QCMCamGroups', data: groups });
                                    }
                                    this.GroupList(groups);
                                    this.resetGroupStudentsList();
                                    break;
                                }
                            }
                        }
                    };
                    dom.appendChild(divStudentsGroupCommands);
                    dom.appendChild(groupNameH4);
                }
                for (let studentId = 0, len = students.length; studentId < len; studentId++) {
                    const student = students[studentId];
                    const divContainerStudent = utils.DOM.create('div', { class: 'columns student p-1 is-vcentered' });
                    const header = utils.DOM.create('header', { class: 'column is-3', text: student.name });
                    divContainerStudent.appendChild(header);
                    const header2 = utils.DOM.create('header', { class: 'column is-3', text: student.firstname });
                    divContainerStudent.appendChild(header2);
                    const divMarker = utils.DOM.create('div', { class: 'column is-2', text: 'Carte n° ' });
                    const spanNumeroMarker = utils.DOM.create('span', { text: String(student.markerId) });
                    divMarker.appendChild(spanNumeroMarker);
                    divContainerStudent.appendChild(divMarker);
                    const divGroup = utils.DOM.create('div', { class: 'column is-2 is-relative', text: 'groupes : ' + student.groups.join(', ') });
                    divContainerStudent.appendChild(divGroup);
                    const divContainerActions = utils.DOM.create('div', { class: 'column' });
                    const divDropDownActions = utils.DOM.create('div', { class: 'dropdown' });
                    divContainerActions.appendChild(divDropDownActions);
                    const divDropDownTrigger = utils.DOM.create('div', { class: 'dropdown-trigger' });
                    divDropDownActions.appendChild(divDropDownTrigger);
                    const buttonDropDownTrigger = utils.DOM.createButton({ class: 'button' });
                    buttonDropDownTrigger.setAttribute('aria-haspopup', 'true');
                    buttonDropDownTrigger.setAttribute('aria-controls', 'dropdown-menu');
                    buttonDropDownTrigger.appendChild(utils.DOM.create('span', { text: 'Actions' }));
                    buttonDropDownTrigger.appendChild(utils.DOM.create('span', { class: 'icon is-small' }).appendChild(utils.DOM.create('i', { class: 'ri-arrow-down-s-line' })));
                    buttonDropDownTrigger.onclick = () => {
                        const hisClass = divDropDownActions.classList;
                        const isActive = hisClass.contains('is-active');
                        document.querySelectorAll('.student .dropdown.is-active').forEach(el => { el.classList.remove('is-active'); });
                        if (!isActive)
                            divDropDownActions.classList.add('is-active');
                    };
                    divDropDownTrigger.appendChild(buttonDropDownTrigger);
                    const divDropDownMenu = utils.DOM.create('div', { class: 'dropdown-menu', id: 'userEdit-' + String(student.markerId) });
                    divDropDownMenu.setAttribute('role', 'menu');
                    divDropDownActions.appendChild(divDropDownMenu);
                    const divDropDownContent = utils.DOM.create('div', { class: 'dropdown-content' });
                    divDropDownMenu.appendChild(divDropDownContent);
                    const buttonPrintMarker = utils.DOM.createAnchor({ class: 'dropdown-item' });
                    const iPrint = utils.DOM.create('i', { class: 'ri-printer-line' });
                    buttonPrintMarker.appendChild(iPrint);
                    buttonPrintMarker.appendChild(document.createTextNode(' Marqueur'));
                    buttonPrintMarker.onclick = () => {
                        divDropDownActions.classList.remove('is-active');
                        const fenetre = window.open('generator.html?id=' + String(student.markerId) + '&name=' + student.name + (student.firstname !== '' ? ' ' + student.firstname : ''));
                        if (fenetre !== null)
                            fenetre.onclose = () => { return false; };
                    };
                    divDropDownContent.appendChild(buttonPrintMarker);
                    const buttonEdit = utils.DOM.createAnchor({ class: 'dropdown-item' });
                    const i = utils.DOM.create('i', { class: 'ri-edit-line' });
                    buttonEdit.appendChild(i);
                    buttonEdit.appendChild(document.createTextNode(' Éditer'));
                    buttonEdit.onclick = () => {
                        if (header.contentEditable === 'true')
                            return false;
                        let changes = false;
                        const name = student.name;
                        const firstname = student.firstname;
                        const markerId = student.markerId;
                        const groupList = student.groups;
                        divDropDownActions.classList.remove('is-active');
                        divDropDownActions.classList.add('is-hidden');
                        header.contentEditable = 'true';
                        header2.contentEditable = 'true';
                        spanNumeroMarker.innerHTML = '';
                        const listOfDisponibleMarkers = group.getListOfDisponibleMarkers();
                        listOfDisponibleMarkers.unshift(0, student.markerId);
                        const selectMarkerId = this.createSelect(listOfDisponibleMarkers, student.markerId);
                        selectMarkerId.classList.add('select');
                        selectMarkerId.onchange = () => { student.markerId = Number(selectMarkerId.value); };
                        spanNumeroMarker.appendChild(selectMarkerId);
                        header.classList.add('has-background-link-light');
                        header2.classList.add('has-background-link-light');
                        const editGroupsButton = utils.DOM.createButton({ html: '<i class="ri-user-follow-line"></i>', class: 'button is-small' });
                        divGroup.appendChild(editGroupsButton);
                        const modal = this.createGroupCheckList(student, groups);
                        modal.classList.add('is-hidden', 'modal-select-student-groups');
                        divGroup.appendChild(modal);
                        editGroupsButton.onclick = () => {
                            modal.classList.toggle('is-hidden');
                        };
                        const confirmButton = utils.DOM.createButton({ html: '<i class="ri-checkbox-circle-line"></i>', class: 'is-success button ml-3 is-outlined is-small', title: 'Valider les modifications' });
                        divContainerActions.appendChild(confirmButton);
                        const cancelButton = utils.DOM.createButton({ html: '<i class="ri-close-circle-line"></i>', class: 'is-danger button ml-3 is-outlined is-small', title: 'Annuler les modifications' });
                        divContainerActions.appendChild(cancelButton);
                        confirmButton.onclick = () => {
                            header.contentEditable = 'false';
                            header.classList.remove('has-background-link-light');
                            header2.contentEditable = 'false';
                            header2.classList.remove('has-background-link-light');
                            spanNumeroMarker.innerText = String(student.markerId);
                            if (header.innerText !== '')
                                student.name = header.innerText;
                            if (header2.innerText !== '')
                                student.firstname = header2.innerText;
                            if (name !== student.name)
                                changes = true;
                            if (firstname !== student.firstname)
                                changes = true;
                            if (markerId !== student.markerId)
                                changes = true;
                            const StudentGroupList = student.groups.slice().sort();
                            if (!(groupList.length === StudentGroupList.length && groupList.slice().sort().every((value, index) => value === StudentGroupList[index])))
                                changes = true;
                            divGroup.removeChild(editGroupsButton);
                            divGroup.removeChild(modal);
                            divGroup.innerText = 'groupes : ' + student.groups.join((', '));
                            divContainerActions.removeChild(confirmButton);
                            divContainerActions.removeChild(cancelButton);
                            divDropDownActions.classList.remove('is-hidden');
                            // sauvegarde
                            if (changes && storage.isAvailable()) {
                                storage.db.put('store_data', { uid: 'QCMCamGroups', data: groups });
                            }
                        };
                        cancelButton.onclick = () => {
                            header.contentEditable = 'false';
                            header.classList.remove('has-background-link-light');
                            header2.contentEditable = 'false';
                            header2.classList.remove('has-background-link-light');
                            spanNumeroMarker.innerText = String(markerId);
                            header.innerText = name;
                            header2.innerText = firstname;
                            divGroup.removeChild(editGroupsButton);
                            divGroup.removeChild(modal);
                            divGroup.innerText = 'groupes :' + groupList.join(', ');
                            student.groups = groupList;
                            divContainerActions.removeChild(cancelButton);
                            divContainerActions.removeChild(confirmButton);
                            divDropDownActions.classList.remove('is-hidden');
                        };
                    };
                    divDropDownContent.appendChild(buttonEdit);
                    const buttonRemove = utils.DOM.createAnchor({ class: 'dropdown-item' });
                    const i2 = utils.DOM.create('i', { class: 'ri-user-unfollow-line' });
                    buttonRemove.appendChild(i2);
                    buttonRemove.appendChild(document.createTextNode(' Supprimer'));
                    buttonRemove.onclick = () => {
                        divDropDownActions.classList.remove('is-active');
                        if (confirm('Vous allez supprimer ' + student.name + '.\nConfirmez-vous ?')) {
                            student.removeFromGroup(group.name);
                            group.removeStudentById(studentId);
                            this.GroupStudentsList(id, groups);
                        }
                    };
                    divDropDownContent.appendChild(buttonRemove);
                    divContainerStudent.appendChild(divContainerActions);
                    if (dom !== null) {
                        dom.appendChild(divContainerStudent);
                    }
                }
            }
        }
    },
    GroupImportString(result, groups) {
        if (result === '')
            return;
        const importGroup = new Group('Groupe importé');
        let groupNumber = 0;
        let userNumber = 0;
        const groupNames = [];
        if (groups.length > 0) {
            if (!confirm('Ok pour ajouter les groupes\nAnnuler pour remplacer les groupes.')) {
                groups = [];
            }
            else {
                for (const group of groups) {
                    groupNames.push(group.name);
                }
            }
        }
        const defaultGroupName = 'import';
        const markersId = { import: 0 };
        // afficher les données d'une ligne pour effectuer les rapprochements de champs
        const selectIndexes = { 1: 'prenom', 2: 'nom', 3: 'groupe', 4: 'marqueur' };
        const correspondances = {};
        // prendre la première ligne
        const lines = result.split(/[\r\n]+/g);
        const line0 = lines[0].split(/[\t;,]/g);
        const line1 = lines[1].split(/[\t;,]/g);
        const selectContent = `
    <option value=''>Choix</option>
    <option>Prénom</option>
    <option>NOM</option>
    <option>groupe</option>
    <option>marqueur</option>
    `;
        const domImport = document.getElementById('import-2nd');
        domImport === null || domImport === void 0 ? void 0 : domImport.classList.remove('is-hidden');
        if (domImport !== null)
            domImport.innerHTML = '';
        const table = document.createElement('table');
        const thead = document.createElement('thead');
        table.appendChild(thead);
        const TR1 = document.createElement('tr');
        thead.appendChild(TR1);
        const TD1 = document.createElement('td');
        TR1.appendChild(TD1);
        const TD2 = document.createElement('td');
        TR1.appendChild(TD2);
        const TD3 = document.createElement('td');
        TR1.appendChild(TD3);
        const TR2 = document.createElement('tr');
        thead.appendChild(TR2);
        const TH1 = document.createElement('th');
        TH1.innerText = 'Ligne 1';
        const TH2 = document.createElement('th');
        TH2.innerText = 'Ligne 2';
        const TH3 = document.createElement('th');
        TH3.innerText = 'Corresp.';
        TR2.appendChild(TH1);
        TR2.appendChild(TH2);
        TR2.appendChild(TH3);
        const chckbxIgnoreL0 = document.createElement('input');
        chckbxIgnoreL0.type = 'checkbox';
        chckbxIgnoreL0.id = 'ignorel0';
        chckbxIgnoreL0.value = 'true';
        chckbxIgnoreL0.title = 'ignorer';
        TD1.appendChild(chckbxIgnoreL0);
        const chckbxIgnoreL1 = document.createElement('input');
        chckbxIgnoreL1.type = 'checkbox';
        chckbxIgnoreL1.id = 'ignorel1';
        chckbxIgnoreL1.value = 'true';
        chckbxIgnoreL1.title = 'ignorer';
        TD2.appendChild(chckbxIgnoreL1);
        TD3.innerText = '<- Ignorer';
        const tbody = document.createElement('tbody');
        table.appendChild(tbody);
        for (const [index, txt] of line0.entries()) {
            const tr = document.createElement('tr');
            const td0 = document.createElement('td');
            td0.innerText = txt;
            const td1 = document.createElement('td');
            td1.innerText = line1[index];
            const td2 = document.createElement('td');
            const select = document.createElement('select');
            select.id = 'selectCorresp' + String(index);
            select.innerHTML = selectContent;
            select.onchange = () => {
                if (select.selectedIndex > 0) {
                    select.classList.add('green');
                    correspondances[index] = select.selectedIndex;
                }
                else {
                    select.classList.remove('green');
                    correspondances[index] = -1;
                }
            };
            td2.appendChild(select);
            tr.appendChild(td0);
            tr.appendChild(td1);
            tr.appendChild(td2);
            tbody.appendChild(tr);
        }
        domImport === null || domImport === void 0 ? void 0 : domImport.appendChild(table);
        const newBtn = document.createElement('button');
        newBtn.type = 'submit';
        newBtn.classList.add('button', 'is-success');
        newBtn.id = 'btn-import-students';
        newBtn.innerText = 'Valider';
        domImport === null || domImport === void 0 ? void 0 : domImport.appendChild(newBtn);
        newBtn.onclick = (evt) => {
            evt.preventDefault();
            for (const [index, line] of lines.entries()) {
                if (chckbxIgnoreL0.checked && index === 0)
                    continue;
                if (chckbxIgnoreL1.checked && index === 1)
                    continue;
                if (line === '')
                    continue;
                const values = line.split(/[\t;,]/g);
                const newUser = {};
                for (const [ind, value] of values.entries()) {
                    if (correspondances[ind] > 0 && correspondances[ind] < 5) {
                        newUser[selectIndexes[correspondances[ind]]] = value.trim();
                    }
                }
                if (newUser.marqueur === undefined) {
                    let markerId = 0;
                    if (newUser.groupe !== undefined) {
                        if (markersId[newUser.groupe] === undefined) {
                            markersId[newUser.groupe] = 0;
                        }
                        markerId = ++markersId[newUser.groupe];
                    }
                    else {
                        markerId = ++markersId[defaultGroupName];
                    }
                    newUser.marqueur = String(markerId);
                }
                if (newUser.groupe === undefined) {
                    importGroup.addStudent(newUser.nom, newUser.prenom, Number(newUser.marqueur), [defaultGroupName]);
                }
                else {
                    if (!groupNames.includes(newUser.groupe)) {
                        groupNumber++;
                        groupNames.push(newUser.groupe);
                        const group = new Group(newUser.groupe);
                        groups.push(group);
                    }
                    groups[groupNames.indexOf(newUser.groupe)].addStudent(newUser.nom, newUser.prenom, Number(newUser.marqueur), [newUser.groupe]);
                    userNumber++;
                }
            }
            if (importGroup.size > 0)
                groups.push(importGroup);
            Group.save(groups);
            if (domImport !== null) {
                domImport.innerHTML = `<div class="is-red">Import d${groupNumber > 1 ? 'e ' : '’'}${groupNumber} groupe${groupNumber > 1 ? 's' : ''} et de ${userNumber} élèves effectué</div>`;
            }
            this.GroupList(groups);
        };
    },
    editNewStudent(dom, group, groups) {
        const student = new Student('Nom', 'Prénom', [group.name], 0);
        const divContainerStudent = utils.DOM.create('div', { class: 'columns student p-1 is-vcentered' });
        const header = utils.DOM.create('header', { class: 'column is-3', text: student.name });
        divContainerStudent.appendChild(header);
        const header2 = utils.DOM.create('header', { class: 'column is-2', text: student.firstname });
        divContainerStudent.appendChild(header2);
        const divMarker = utils.DOM.create('div', { class: 'column is-2', text: 'Marqueur n° ' });
        const spanNumeroMarker = utils.DOM.create('span', { text: String(student.markerId) });
        divMarker.appendChild(spanNumeroMarker);
        divContainerStudent.appendChild(divMarker);
        const divGroup = utils.DOM.create('div', { class: 'column is-2 is-relative', text: 'groupes : ' + student.groups.join(', ') });
        divContainerStudent.appendChild(divGroup);
        const divContainerActions = utils.DOM.create('div', { class: 'column' });
        const buttonPrintMarker = utils.DOM.createAnchor({ class: 'button' });
        const iPrint = utils.DOM.create('i', { class: 'ri-printer-line' });
        buttonPrintMarker.appendChild(iPrint);
        buttonPrintMarker.appendChild(document.createTextNode(' Marqueur'));
        buttonPrintMarker.onclick = () => {
            const fenetre = window.open('generator.html?id=' + String(student.markerId) + '&name=' + student.name);
            if (fenetre !== null)
                fenetre.onclose = () => { return false; };
        };
        divContainerActions.appendChild(buttonPrintMarker);
        header.contentEditable = 'true';
        header2.contentEditable = 'true';
        spanNumeroMarker.innerHTML = '';
        const listOfDisponibleMarkers = group.getListOfDisponibleMarkers();
        const selectMarkerId = this.createSelect(listOfDisponibleMarkers, student.markerId);
        selectMarkerId.classList.add('select');
        selectMarkerId.onchange = () => { student.markerId = Number(selectMarkerId.value); };
        spanNumeroMarker.appendChild(selectMarkerId);
        header.classList.add('has-background-link-light');
        header2.classList.add('has-background-link-light');
        const editGroupsButton = utils.DOM.createButton({ html: '<i class="ri-user-follow-line"></i>', class: 'button is-small' });
        divGroup.appendChild(editGroupsButton);
        const modal = this.createGroupCheckList(student, groups);
        modal.classList.add('is-hidden', 'modal-select-student-groups');
        divGroup.appendChild(modal);
        editGroupsButton.onclick = () => {
            modal.classList.toggle('is-hidden');
        };
        const confirmButton = utils.DOM.createButton({ html: '<i class="ri-checkbox-circle-line"></i>', class: 'is-success button ml-3 is-outlined is-small', title: 'Valider les modifications' });
        divContainerActions.appendChild(confirmButton);
        const cancelButton = utils.DOM.createButton({ html: '<i class="ri-close-circle-line"></i>', class: 'is-danger button ml-3 is-outlined is-small', title: 'Annuler les modifications' });
        divContainerActions.appendChild(cancelButton);
        confirmButton.onclick = () => {
            if (header.innerText === 'Nom' || header.innerText === '') {
                if (!confirm('Vous n\'avez pas donné de nom à l\'utilisateur !\nConfirmer ?')) {
                    return false;
                }
            }
            student.markerId = Number(selectMarkerId.value);
            student.name = header.innerText;
            student.firstname = header.innerText;
            group.addStudent(student.name, student.firstname, student.markerId, student.groups);
            // sauvegarde
            if (storage.isAvailable()) {
                storage.db.put('store_data', { uid: 'QCMCamGroups', data: groups });
            }
            this.GroupStudentsList(group.name, groups);
        };
        cancelButton.onclick = () => {
            dom.removeChild(divContainerStudent);
        };
        divContainerStudent.appendChild(divContainerActions);
        const h4GroupName = document.querySelector('#students-list > h4');
        if (dom !== null && h4GroupName !== null && h4GroupName.parentNode !== null) {
            h4GroupName.parentNode.insertBefore(divContainerStudent, h4GroupName.nextSibling);
        }
    },
    QCMList(qcms) {
        if (qcms === undefined)
            return;
        const dom = utils.DOM.getById('section-qcms-0');
        if (dom !== null) {
            dom.innerHTML = '';
            qcms.getMiniatures().then(miniatures => {
                for (const [index, question] of miniatures.entries()) {
                    dom.appendChild(this.createQcmCard(qcms, index, question));
                }
                this.renderLatex('section-qcms-0');
                this.setQCMCardsFontSize();
            }).catch(err => { console.error('Erreur récupération miniatures', err); });
        }
    },
    unActiveQCMList() {
        document.querySelectorAll('#qcm-list.menu-list > li > a').forEach(el => { el.classList.remove('is-active'); });
    },
    QCMQuestionsList(name, qcm, qcms, index) {
        this.showModal('waitAction');
        this.inlineEditors = [];
        utils.DOM.addClass('qm-qcm', 'is-hidden');
        utils.DOM.removeClass('qm-qcm-editor', 'is-hidden');
        const editorQCMName = utils.DOM.create('div', { id: 'editor-qcm-name', text: name });
        const questionListName = utils.DOM.getById('question-list-name');
        if (questionListName !== null) {
            questionListName.innerHTML = '';
            questionListName.appendChild(editorQCMName);
            if (qcm !== undefined) {
                InlineEditor.create(editorQCMName, {
                    toolbar: ['undo', 'redo']
                }).then((editor) => {
                    this.inlineEditors.push(editor);
                    editor.editing.view.document.on('blur', () => {
                        const text = utils.text.extractTextFromTags(editor.getData());
                        if (qcm.name !== text) {
                            qcm.name = text;
                            qcm.save();
                            qcms.list[index][1] = text;
                            qcms.save();
                        }
                    });
                }).catch((error) => { console.error('Pb création éditeur', error); });
            }
        }
        const dom = utils.DOM.getById('questions-list');
        if (dom !== null) {
            dom.innerHTML = '';
            if (qcm !== undefined) {
                currentQcm = qcm;
                editorQCMName.dataset.id = qcm.id;
                const container = utils.DOM.create('div', { class: 'container' });
                qcm.loadQuestions().then(questions => {
                    currentQuestions = questions;
                    for (const [index, question] of questions.entries()) {
                        container.appendChild(this.displayQuestionEditor(question, index, qcm, qcms, name));
                    }
                    dom.appendChild(container);
                    const divImageInCenter = utils.DOM.create('div', { class: 'has-text-centered pointer' });
                    const imagePlus = utils.DOM.createImage({ src: './images/plus-circle-1427-svgrepo-com.svg', title: 'Ajouter une réponse' });
                    divImageInCenter.appendChild(imagePlus);
                    divImageInCenter.onclick = () => {
                        // création des deux premières questions
                        const newQuestion = qcm.createQuestion('Nouvelle question');
                        newQuestion.addAnwser('');
                        newQuestion.addAnwser('');
                        newQuestion.save();
                        qcm.save();
                        container.appendChild(this.displayQuestionEditor(newQuestion, qcm.questionsList.length - 1, qcm, qcms, ''));
                    };
                    dom.appendChild(divImageInCenter);
                    // TODO : à revoir !!! ckeditor enregistre la taille des images et les restitue après le changement :(
                    setTimeout(() => {
                        /** utils.image.calculateSizeInEm('questions-list')
                        utils.image.makeEditable('qm-qcm-editor') */
                        this.hideModal(document.getElementById('waitAction'));
                    }, 1200);
                    this.setQuestionFontSize();
                }).catch(err => { console.error('Erreur de chargement des questions', err); });
                // this.renderLatex('questions-list')
            }
            else
                dom.appendChild(document.createTextNode('?! Questionnaire non trouvé !?'));
        }
        else {
            this.hideModal(document.getElementById('waitAction'));
        }
    },
    refreshQuestions(qcm, qcms, name) {
        const dom = utils.DOM.getById('questions-list');
        if (dom !== null) {
            dom.innerHTML = '';
            const container = utils.DOM.create('div', { class: 'container' });
            for (const [index, question] of currentQuestions.entries()) {
                container.appendChild(this.displayQuestionEditor(question, index, qcm, qcms, name));
            }
            dom.appendChild(container);
            const divImageInCenter = utils.DOM.create('div', { class: 'has-text-centered pointer' });
            const imagePlus = utils.DOM.createImage({ src: './images/plus-circle-1427-svgrepo-com.svg', title: 'Ajouter une question' });
            divImageInCenter.appendChild(imagePlus);
            divImageInCenter.onclick = () => {
                // création des deux premières questions
                const newQuestion = qcm.createQuestion('Nouvelle question');
                newQuestion.addAnwser('');
                newQuestion.addAnwser('');
                newQuestion.save();
                qcm.save();
                container.appendChild(this.displayQuestionEditor(newQuestion, qcm.questionsList.length - 1, qcm, qcms, ''));
            };
            dom.appendChild(divImageInCenter);
            /** setTimeout(() => {
              utils.image.calculateSizeInEm('questions-list')
              utils.image.makeEditable('qm-qcm-editor')
            }, 300)*/
            this.setQuestionFontSize();
        }
    },
    displayQuestionEditor(question, index, qcm, qcms, name) {
        const container = utils.DOM.create('article');
        const qcmId = qcms.getQcmIndex(qcm.id);
        let timeOutTextSizer;
        const questionNumero = utils.DOM.create('h2', { text: 'Question n°' + String(index + 1), class: 'title has-background-grey-light p-2' });
        container.appendChild(questionNumero);
        const buttonDelete = utils.DOM.createButton({ class: 'button ml-4', html: '<i class="ri-delete-bin-line"></i>' });
        buttonDelete.onclick = () => {
            if (confirm('Supprimer la question ' + String(index + 1) + ' ?')) {
                qcm.removeQuestion(index);
                qcm.save();
                if (index === 0 && qcmId !== undefined) {
                    qcms.list[qcmId][2] = qcm.questionsList[0];
                    qcms.save();
                }
                currentQuestions === null || currentQuestions === void 0 ? void 0 : currentQuestions.splice(index, 1);
                this.refreshQuestions(qcm, qcms, name);
            }
        };
        questionNumero.appendChild(buttonDelete);
        const questionCommands = utils.DOM.create('div', { class: 'question-commands' });
        const questionContainer = utils.DOM.create('div', { class: 'question' + ' ' + question.displayMode, id: 'questionInList' + String(index) });
        if (!isNaN(question.textSize))
            questionContainer.style.fontSize = String(question.textSize) + 'em';
        const div = utils.DOM.create('div');
        /* display mode */
        const divDropDownActions = utils.DOM.create('div', { class: 'dropdown ml-3' });
        div.appendChild(divDropDownActions);
        const divDropDownTrigger = utils.DOM.create('div', { class: 'dropdown-trigger' });
        divDropDownActions.appendChild(divDropDownTrigger);
        const buttonDropDownTrigger = utils.DOM.createButton({ class: 'button' });
        buttonDropDownTrigger.setAttribute('aria-haspopup', 'true');
        buttonDropDownTrigger.setAttribute('aria-controls', 'dropdown-menu');
        buttonDropDownTrigger.appendChild(utils.DOM.create('span', { text: 'Affichage' }));
        buttonDropDownTrigger.appendChild(utils.DOM.create('span', { class: 'icon is-small' }).appendChild(utils.DOM.create('i', { class: 'ri-arrow-down-s-line' })));
        buttonDropDownTrigger.onclick = () => {
            const hisClass = divDropDownActions.classList;
            const isActive = hisClass.contains('is-active');
            document.querySelectorAll('#questions-list-container .dropdown.is-active').forEach(el => { el.classList.remove('is-active'); });
            if (!isActive)
                divDropDownActions.classList.add('is-active');
        };
        divDropDownTrigger.appendChild(buttonDropDownTrigger);
        const divDropDownMenu = utils.DOM.create('div', { class: 'dropdown-menu', id: 'questionEdit-' + String(index) });
        divDropDownMenu.setAttribute('role', 'menu');
        divDropDownActions.appendChild(divDropDownMenu);
        const divDropDownContent = utils.DOM.create('div', { class: 'dropdown-content' });
        divDropDownMenu.appendChild(divDropDownContent);
        const buttonDisplayClassic = utils.DOM.createAnchor({ class: 'dropdown-item' });
        const iPrint = utils.DOM.create('i', { class: 'ri-list-check' });
        buttonDisplayClassic.appendChild(iPrint);
        buttonDisplayClassic.appendChild(document.createTextNode(' liste de texte'));
        buttonDisplayClassic.onclick = () => {
            divDropDownActions.classList.toggle('is-active');
            question.displayMode = 'classic';
            questionContainer.classList.remove('imageAbove', 'imageAside', 'imagesInAnswers');
            question.save();
        };
        divDropDownContent.appendChild(buttonDisplayClassic);
        const buttonImage = utils.DOM.createAnchor({ class: 'dropdown-item' });
        buttonImage.appendChild(utils.DOM.create('i', { class: 'ri-image-line' }));
        buttonImage.appendChild(document.createTextNode(' Image au dessus'));
        buttonImage.onclick = () => {
            divDropDownActions.classList.toggle('is-active');
            question.displayMode = 'imageAbove';
            questionContainer.classList.remove('imageAside', 'imagesInAnswers');
            questionContainer.classList.add('imageAbove');
            question.save();
        };
        divDropDownContent.appendChild(buttonImage);
        const buttonImageAside = utils.DOM.createAnchor({ class: 'dropdown-item' });
        buttonImageAside.appendChild(utils.DOM.create('i', { class: 'ri-indent-decrease' }));
        buttonImageAside.appendChild(document.createTextNode(' Image à gauche'));
        buttonImageAside.onclick = () => {
            divDropDownActions.classList.toggle('is-active');
            question.displayMode = 'imageAside';
            questionContainer.classList.remove('imageAbove', 'imagesInAnswers');
            questionContainer.classList.add('imageAside');
            question.save();
        };
        divDropDownContent.appendChild(buttonImageAside);
        const buttonImagesInAnswers = utils.DOM.createAnchor({ class: 'dropdown-item' });
        const i2 = utils.DOM.create('i', { class: 'ri-gallery-line' });
        buttonImagesInAnswers.appendChild(i2);
        buttonImagesInAnswers.appendChild(document.createTextNode(' Images dans les réponses'));
        buttonImagesInAnswers.onclick = () => {
            divDropDownActions.classList.toggle('is-active');
            question.displayMode = 'imagesInAnswers';
            questionContainer.classList.remove('imageAbove', 'imageAside');
            questionContainer.classList.add('imagesInAnswers');
            question.save();
        };
        divDropDownContent.appendChild(buttonImagesInAnswers);
        /* shuffle mode */
        const shuffleModeQuestion = utils.DOM.createSwitchButton('shuffleModeQuestion' + String(index));
        if (question.shuffleMode)
            shuffleModeQuestion.checked = true;
        shuffleModeQuestion.title = 'Mélange l’ordre des réponses';
        shuffleModeQuestion.onclick = () => {
            question.shuffleMode = shuffleModeQuestion.checked;
            question.save();
            /* Mélange de l'affichage inutile.
            answersContainer.innerHTML = ''
            const answers = [...question.answers]
            if (question.shuffleMode) utils.array.shuffle(answers)
            for (const answer of answers) {
              const answerContent = utils.DOM.create('li', { class: 'answer ' + question.type })
              answerContent.innerHTML = answer.content
              if (answer.isCorrect) answerContent.classList.add('is-correct')
              answerContent.onchange = () => {
                answer.content = answerContent.innerHTML
                question.save()
              }
              answersContainer.appendChild(answerContent)
            }
            this.renderLatex('questions-list-container')*/
        };
        div.appendChild(shuffleModeQuestion);
        div.appendChild(utils.DOM.createSwitchLabelButton('shuffleModeQuestion' + String(index), 'Mélanger'));
        /* answer mode */
        const multipleAnswerModeQuestion = utils.DOM.createSwitchButton('multipleAnswerModeQuestion' + String(index), 'is-info');
        if (question.multipleAnswerMode)
            multipleAnswerModeQuestion.checked = true;
        multipleAnswerModeQuestion.onclick = () => { question.multipleAnswerMode = multipleAnswerModeQuestion.checked; qcm.save(); };
        div.appendChild(multipleAnswerModeQuestion);
        div.appendChild(utils.DOM.createSwitchLabelButton('multipleAnswerModeQuestion' + String(index), 'Réponse multiple'));
        /* chronometer mode */
        const timedMode = utils.DOM.createSwitchButton('timedMode' + String(index), 'is-link');
        if (question.timedMode)
            timedMode.checked = true;
        timedMode.onclick = () => { question.timedMode = timedMode.checked; question.save(); };
        div.appendChild(timedMode);
        div.appendChild(utils.DOM.createSwitchLabelButton('timedMode' + String(index), 'Chronométrer'));
        /* zoom buttons */
        const zoomIn = utils.DOM.createImage({ src: 'images/zoom-in-line.svg', class: 'btn32 pointer' });
        zoomIn.onclick = () => {
            question.zoomIn();
            questionContainer.style.fontSize = String(question.textSize) + 'em';
            if (timeOutTextSizer !== undefined) {
                timeOutTextSizer = undefined;
            }
            timeOutTextSizer = setTimeout(() => {
                question.save();
            }, 3000);
        };
        const zoom1 = utils.DOM.createButton({ text: ':', class: 'button is-white' });
        zoom1.onclick = () => {
            question.textSize = 1;
            questionContainer.style.fontSize = '1em';
            if (timeOutTextSizer !== undefined) {
                timeOutTextSizer = undefined;
            }
            timeOutTextSizer = setTimeout(() => {
                question.save();
            }, 3000);
        };
        const zoomOut = utils.DOM.createImage({ src: 'images/zoom-out-line.svg', class: 'btn32 pointer' });
        zoomOut.onclick = () => {
            question.zoomOut();
            questionContainer.style.fontSize = String(question.textSize) + 'em';
            if (timeOutTextSizer !== undefined) {
                timeOutTextSizer = undefined;
            }
            timeOutTextSizer = setTimeout(() => {
                question.save();
            }, 3000);
        };
        div.appendChild(zoomOut);
        div.appendChild(zoom1);
        div.appendChild(zoomIn);
        /* div inclusion */
        const divDropDownMoveActions = utils.DOM.create('div', { class: 'dropdown ml-3' });
        div.appendChild(divDropDownMoveActions);
        const divDropDownTrigger2 = utils.DOM.create('div', { class: 'dropdown-trigger' });
        divDropDownMoveActions.appendChild(divDropDownTrigger2);
        const buttonDropDownTrigger2 = utils.DOM.createButton({ class: 'button' });
        buttonDropDownTrigger2.setAttribute('aria-haspopup', 'true');
        buttonDropDownTrigger2.setAttribute('aria-controls', 'dropdown-menu');
        buttonDropDownTrigger2.appendChild(utils.DOM.create('span', { text: 'Déplacer' }));
        buttonDropDownTrigger2.appendChild(utils.DOM.create('span', { class: 'icon is-small' }).appendChild(utils.DOM.create('i', { class: 'ri-arrow-down-s-line' })));
        buttonDropDownTrigger2.onclick = () => {
            const hisClass = divDropDownMoveActions.classList;
            const isActive = hisClass.contains('is-active');
            document.querySelectorAll('#questions-list-container .dropdown.is-active').forEach(el => { el.classList.remove('is-active'); });
            if (!isActive)
                divDropDownMoveActions.classList.add('is-active');
        };
        divDropDownTrigger2.appendChild(buttonDropDownTrigger2);
        const divDropDownMenu2 = utils.DOM.create('div', { class: 'dropdown-menu', id: 'questionMove-' + String(index) });
        divDropDownMenu2.setAttribute('role', 'menu');
        divDropDownMoveActions.appendChild(divDropDownMenu2);
        const divDropDownContent2 = utils.DOM.create('div', { class: 'dropdown-content' });
        divDropDownMenu2.appendChild(divDropDownContent2);
        const questionId = index;
        if (index > 0) {
            const buttonMoveToTop = utils.DOM.createAnchor({ class: 'dropdown-item' });
            const itop = utils.DOM.create('i', { class: 'ri-skip-up-line' });
            buttonMoveToTop.appendChild(itop);
            buttonMoveToTop.appendChild(document.createTextNode(' en premier'));
            buttonMoveToTop.onclick = () => {
                qcm.moveQuestionOnTop(questionId);
                qcm.save();
                if (qcmId !== undefined) {
                    qcms.list[qcmId][2] = qcm.questionsList[0];
                    qcms.save();
                }
                const thisQuestion = currentQuestions[index];
                currentQuestions.splice(index, 1);
                currentQuestions.splice(0, 0, thisQuestion);
                this.refreshQuestions(qcm, qcms, name);
                // this.QCMQuestionsList(name, qcm, qcms, index)
            };
            divDropDownContent2.appendChild(buttonMoveToTop);
            const buttonMoveUp = utils.DOM.createAnchor({ class: 'dropdown-item' });
            const iup = utils.DOM.create('i', { class: 'ri-arrow-up-s-line' });
            buttonMoveUp.appendChild(iup);
            buttonMoveUp.appendChild(document.createTextNode(' monter'));
            buttonMoveUp.onclick = () => {
                qcm.moveQuestionUp(questionId);
                qcm.save();
                if (index === 1 && qcmId !== undefined) {
                    qcms.list[qcmId][2] = qcm.questionsList[0];
                    qcms.save();
                }
                const thisQuestion = currentQuestions[index];
                currentQuestions.splice(index, 1);
                currentQuestions.splice(index - 1, 0, thisQuestion);
                this.refreshQuestions(qcm, qcms, name);
            };
            divDropDownContent2.appendChild(buttonMoveUp);
        }
        if (index < qcm.questionsList.length - 1) {
            const buttonMoveDown = utils.DOM.createAnchor({ class: 'dropdown-item' });
            const idown = utils.DOM.create('i', { class: 'ri-arrow-down-s-line' });
            buttonMoveDown.appendChild(idown);
            buttonMoveDown.appendChild(document.createTextNode(' descendre'));
            buttonMoveDown.onclick = () => {
                qcm.moveQuestionDown(questionId);
                qcm.save();
                if (index === 0 && qcmId !== undefined) {
                    qcms.list[qcmId][2] = qcm.questionsList[0];
                    qcms.save();
                }
                const thisQuestion = currentQuestions[index];
                currentQuestions.splice(index, 1);
                currentQuestions.splice(index + 1, 0, thisQuestion);
                this.refreshQuestions(qcm, qcms, name);
            };
            divDropDownContent2.appendChild(buttonMoveDown);
            const buttonMoveToBottom = utils.DOM.createAnchor({ class: 'dropdown-item' });
            const ibottom = utils.DOM.create('i', { class: 'ri-skip-down-line' });
            buttonMoveToBottom.appendChild(ibottom);
            buttonMoveToBottom.appendChild(document.createTextNode(' en dernier'));
            buttonMoveToBottom.onclick = () => {
                qcm.moveQuestionToBottom(questionId);
                qcm.save();
                if (index === 0 && qcmId !== undefined) {
                    qcms.list[qcmId][2] = qcm.questionsList[0];
                    qcms.save();
                }
                const thisQuestion = currentQuestions[index];
                currentQuestions.splice(index, 1);
                currentQuestions.push(thisQuestion);
                this.refreshQuestions(qcm, qcms, name);
            };
            divDropDownContent2.appendChild(buttonMoveToBottom);
        }
        questionCommands.appendChild(div);
        const questionHeader = utils.DOM.create('header', { class: 'question-content ' + question.type });
        questionHeader.innerHTML = question.content;
        InlineEditor.create(questionHeader).then(editor => {
            this.inlineEditors.push(editor);
            editor.editing.view.document.on('blur', () => {
                if (question.content !== editor.getData()) {
                    question.content = editor.getData();
                    question.save();
                }
            });
        }).catch((error) => { console.error('Pb création éditeur', error); });
        const addAnswerButton = utils.DOM.create('div', { class: 'has-text-centered pointer is-hidden' });
        const imagePlus = utils.DOM.createImage({ src: './images/plus-circle-1427-svgrepo-com.svg', title: 'Ajouter une question' });
        addAnswerButton.appendChild(imagePlus);
        addAnswerButton.onclick = () => {
            const answerDestroy = utils.DOM.create('div', { class: 'absolute-left is-clickable answer-destroy' });
            answerDestroy.innerHTML = '<i class="ri-delete-bin-6-line"></i>';
            answerDestroy.onclick = () => {
                const list = [...answersContainer.children];
                const indexOfAnswer = list.indexOf(answerContent) / 3;
                question.removeAnswer(indexOfAnswer);
                answersContainer.removeChild(answerDestroy);
                answersContainer.removeChild(answerContent);
                answersContainer.removeChild(answerIsGood);
                answersList.splice(indexOfAnswer, 1);
                question.save();
                if (list.length === 12) {
                    addAnswerButton.classList.remove('is-hidden');
                }
            };
            const newAnswer = question.addAnwser('');
            answersList.push(newAnswer);
            const answerContent = utils.DOM.create('li', { class: 'answer ' + question.type });
            answerContent.innerHTML = newAnswer.content;
            const answerIsGood = utils.DOM.create('div', { class: 'absolute-left is-clickable answer-is-good' });
            answerIsGood.innerHTML = '<i class="ri-checkbox-line"></i>';
            answerIsGood.onclick = () => {
                if (!question.multipleAnswerMode) {
                    for (const localanswer of question.answers) {
                        if (localanswer !== newAnswer) {
                            localanswer.isCorrect = false;
                        }
                    }
                    document.querySelectorAll('#questionInList' + String(index) + ' li.answer').forEach(el => { el.classList.remove('is-correct'); });
                }
                newAnswer.isCorrect = !newAnswer.isCorrect;
                if (newAnswer.isCorrect)
                    answerContent.classList.add('is-correct');
                else
                    answerContent.classList.remove('is-correct');
                question.save();
            };
            InlineEditor.create(answerContent).then(editor => {
                this.inlineEditors.push(editor);
                editor.editing.view.document.on('blur', () => {
                    if (newAnswer.content !== editor.getData()) {
                        newAnswer.content = editor.getData();
                        question.save();
                    }
                });
            })
                .catch((error) => { console.error('Problème initialisation éditeur.', error); });
            answersContainer.appendChild(answerContent);
            answersContainer.appendChild(answerIsGood);
            answersContainer.appendChild(answerDestroy);
            if (answersList.length < 4) {
                addAnswerButton.classList.remove('is-hidden');
            }
            else {
                addAnswerButton.classList.add('is-hidden');
            }
        };
        const answersContainer = utils.DOM.create('ol', { class: 'answers ' + question.type + ' is-relative' });
        const answersList = [...question.answers];
        if (answersList.length < 4) {
            addAnswerButton.classList.remove('is-hidden');
        }
        // if (question.shuffleMode) utils.array.shuffle(answersList)
        for (const answer of answersList) {
            const answerContent = utils.DOM.create('li', { class: 'answer ' + question.type });
            answerContent.innerHTML = answer.content;
            const answerDestroy = utils.DOM.create('div', { class: 'absolute-left is-clickable answer-destroy' });
            answerDestroy.innerHTML = '<i class="ri-delete-bin-6-line"></i>';
            answerDestroy.onclick = () => {
                const list = [...answersContainer.children];
                const indexOfAnswer = list.indexOf(answerContent) / 3;
                question.removeAnswer(indexOfAnswer);
                answersContainer.removeChild(answerDestroy);
                answersContainer.removeChild(answerContent);
                answersContainer.removeChild(answerIsGood);
                answersList.splice(indexOfAnswer, 1);
                question.save();
                if (list.length === 12) {
                    addAnswerButton.classList.remove('is-hidden');
                }
            };
            const answerIsGood = utils.DOM.create('div', { class: 'absolute-left is-clickable answer-is-good' });
            answerIsGood.innerHTML = '<i class="ri-checkbox-line"></i>';
            answerIsGood.onclick = () => {
                if (!question.multipleAnswerMode) {
                    for (const localanswer of question.answers) {
                        if (localanswer !== answer) {
                            localanswer.isCorrect = false;
                        }
                    }
                    document.querySelectorAll('#questionInList' + String(index) + ' li.answer').forEach(el => { el.classList.remove('is-correct'); });
                }
                answer.isCorrect = !answer.isCorrect;
                if (answer.isCorrect)
                    answerContent.classList.add('is-correct');
                else
                    answerContent.classList.remove('is-correct');
                question.save();
            };
            if (answer.isCorrect) {
                answerContent.classList.add('is-correct');
            }
            InlineEditor.create(answerContent).then(editor => {
                this.inlineEditors.push(editor);
                editor.editing.view.document.on('blur', () => {
                    const textToSave = editor.getData();
                    if (answer.content !== textToSave) {
                        answer.content = textToSave;
                        question.save();
                    }
                });
            })
                .catch((error) => { console.error('Problème initialisation éditeur.', error); });
            answersContainer.appendChild(answerContent);
            answersContainer.appendChild(answerIsGood);
            answersContainer.appendChild(answerDestroy);
        }
        questionContainer.appendChild(questionHeader);
        questionContainer.appendChild(answersContainer);
        questionContainer.appendChild(addAnswerButton);
        container.appendChild(questionCommands);
        container.appendChild(questionContainer);
        return container;
    },
    // eslint-disable-next-line @typescript-eslint/no-misused-promises
    async statisticsDisplay() {
        // Affiche les statistiques enregistrées pour le qcm en cours.
        if (votes === undefined) {
            const voteObject = localStorage.getItem('votes');
            if (voteObject !== null) {
                votes = Votes.remake(JSON.parse(voteObject));
            }
            else {
                console.warn('questionStatistics', 'Pas de données à afficher');
                return;
            }
        }
        // répartition par question
        if (currentQcm === undefined) {
            const qcmId = await storage.db.get('store_data', 'QCMCamlatestSelectedQCM');
            if (qcmId !== undefined) {
                currentQcm = await Qcm.load(qcmId.data);
                currentQuestions = await currentQcm.loadQuestions();
                if (currentQuestions.length === 0) {
                    console.warn('statisticsDisplay', 'Problème de récupération des questions');
                    return;
                }
            }
            else {
                console.warn('statisticsDisplay', 'Pas de dernier Qcm');
                return;
            }
        }
        const $container = utils.DOM.getById('stats-container');
        if ($container !== null) {
            $container.innerHTML = '';
            for (const [index, question] of currentQuestions.entries()) {
                this.questionStatistics(index, $container, question);
            }
            display.renderLatex('stats-container');
        }
        else {
            console.warn('statisticsDisplay', 'Pas de container pour afficher les stats');
        }
        // Affichage
    },
    questionStatistics(index, container, question) {
        // Affiche les stats pour la question en cours
        // récupère les réponses fournies pour la question
        const stats = votes.getAnswersOfQuestion(index);
        if (utils.object.getLength(stats) > 0) {
            if (container !== null) {
                const article = utils.DOM.create('article', { class: 'cell has-text-centered' });
                if (question !== undefined) {
                    const divEnonce = utils.DOM.create('div');
                    divEnonce.innerHTML = question.content;
                    article.appendChild(divEnonce);
                }
                const canvasContainer = utils.DOM.create('div', { class: 'square' });
                const canvasStats = utils.DOM.createCanvas();
                canvasContainer.appendChild(canvasStats);
                article.appendChild(canvasContainer);
                container.appendChild(article);
                const colors = ['#3e95cd', '#3e95cd', '#3e95cd', '#3e95cd'];
                const colorsGoodAnswers = ['#3e95cd', '#3e95cd', '#3e95cd', '#3e95cd'];
                let count = 0;
                if (question === undefined)
                    question = currentQuestions[currentQuestionIndex - 1];
                question === null || question === void 0 ? void 0 : question.answers.forEach(answer => {
                    if (answer.isCorrect) {
                        colorsGoodAnswers[count] = '#adff2f';
                    }
                    count++;
                });
                const data = {
                    type: 'bar',
                    data: {
                        labels: ['A', 'B', 'C', 'D'],
                        datasets: [{
                                label: 'Réponses question ' + String(index + 1),
                                backgroundColor: colors,
                                data: [
                                    stats.A !== undefined ? stats.A : 0,
                                    stats.B !== undefined ? stats.B : 0,
                                    stats.C !== undefined ? stats.C : 0,
                                    stats.D !== undefined ? stats.D : 0
                                ]
                            }]
                    },
                    options: {
                        responsive: true,
                        indexAxis: 'y'
                    }
                };
                const chart = new Chart(canvasStats, data);
                if (chart === null)
                    console.warn('Impossible de créer le graphique.', index + 1, question);
                const buttonShowGood = utils.DOM.createButton({ text: 'Révéler', class: 'button' });
                article.appendChild(buttonShowGood);
                buttonShowGood.onclick = () => {
                    if (chart !== null) {
                        chart.data.datasets[0].backgroundColor = colorsGoodAnswers;
                        chart.update();
                    }
                };
            }
        }
        else {
            console.warn('questionStatistics', 'Pas de stats à afficher');
        }
    },
    showGoodAnswersOfStudents() {
        if (currentGroup === undefined)
            return;
        for (const id in votes.markersAnswers) {
            if (votes.markersAnswers[id][currentQuestionIndex - 1] !== undefined) {
                const goodAnswers = utils.numberToLetter(currentQuestions[currentQuestionIndex - 1].getGoodAnswer());
                if (utils.array.areEqual(votes.markersAnswers[id][currentQuestionIndex - 1].value, goodAnswers)) {
                    utils.DOM.addClass('marker' + id, 'hasgood');
                }
            }
        }
    },
    displayStatsOfAnswers() {
        const $containerSlide = utils.DOM.getById('QCMCamShow');
        const $container = utils.DOM.create('div', { class: 'message absolute' });
        const divheader = utils.DOM.create('div', { class: 'message-header' });
        const p = utils.DOM.create('p', { text: 'Réponses à la question' });
        const b = utils.DOM.createButton({ class: 'delete' });
        b.ariaLabel = 'delete';
        b.onclick = () => {
            $containerSlide === null || $containerSlide === void 0 ? void 0 : $containerSlide.removeChild($container);
        };
        $container.appendChild(divheader);
        divheader.appendChild(p);
        divheader.appendChild(b);
        const divbody = utils.DOM.create('div', { class: 'message-body' });
        $container.appendChild(divbody);
        if ($containerSlide !== null) {
            $containerSlide.appendChild($container);
            utils.DOM.dragElement($container);
            this.questionStatistics(currentQuestionIndex - 1, divbody);
        }
    },
    emptyQCMQuestionsList() {
        const questionListName = utils.DOM.getById('question-list-name');
        if (questionListName !== null) {
            questionListName.innerHTML = '';
            questionListName.appendChild(document.createTextNode('Sélectionner un QCM...'));
        }
        const dom = utils.DOM.getById('questions-list');
        if (dom !== null) {
            dom.innerHTML = `<div class="py-6 is-size-3 has-text-grey-light has-text-weight-bold is-flex">
      <div class="is-flex is-justify-content-center is-flex-direction-column mx-4"><i
          class="ri-arrow-left-s-line"></i></div>
      <div>Sélectionner/Créer/Charger un qcm<br> pour voir et éditer ses questions</div>
    </div>`;
        }
    },
    QCMNameEdit() {
        const editorQCMName = utils.DOM.getById('editor-qcm-name');
        if (editorQCMName !== null) {
            editorQCMName.contentEditable = 'true';
            editorQCMName.classList.add('editable');
            editorQCMName.dataset.lastName = editorQCMName.innerText;
            utils.DOM.addClass('btn-edit-qcm-name', 'is-hidden');
            utils.DOM.removeClass('btn-validate-edit-qcm-name', 'is-hidden');
            utils.DOM.removeClass('btn-cancel-edit-qcm-name', 'is-hidden');
        }
    },
    QCMValidateNameEdit(qcms) {
        const editorQCMName = utils.DOM.getById('editor-qcm-name');
        if (editorQCMName !== null) {
            const qcmID = editorQCMName.dataset.id;
            editorQCMName.classList.remove('editable');
            editorQCMName.contentEditable = 'false';
            if (currentQcm !== undefined && qcmID === currentQcm.id) {
                currentQcm.name = editorQCMName.innerText;
                currentQcm.save();
                qcms.updateQcm(currentQcm);
            }
        }
        utils.DOM.removeClass('btn-edit-qcm-name', 'is-hidden');
        utils.DOM.addClass('btn-validate-edit-qcm-name', 'is-hidden');
        utils.DOM.addClass('btn-cancel-edit-qcm-name', 'is-hidden');
    },
    QCMCancelNameEdit() {
        const editorQCMName = utils.DOM.getById('editor-qcm-name');
        if (editorQCMName !== null) {
            editorQCMName.classList.remove('editable');
            if (editorQCMName.dataset.lastName !== undefined)
                editorQCMName.innerText = editorQCMName.dataset.lastName;
            editorQCMName.contentEditable = 'false';
        }
        utils.DOM.removeClass('btn-edit-qcm-name', 'is-hidden');
        utils.DOM.addClass('btn-validate-edit-qcm-name', 'is-hidden');
        utils.DOM.addClass('btn-cancel-edit-qcm-name', 'is-hidden');
    },
    QCMDelete(qcms) {
        if (confirm('Vous êtes sur le point de supprimer le QCM.\nConfirmer ?')) {
            const editorQCMName = utils.DOM.getById('editor-qcm-name');
            if (editorQCMName !== null) {
                const qcmID = editorQCMName.dataset.id;
                if (currentQcm !== undefined && qcmID === currentQcm.id) {
                    qcms.deleteQcmById(qcmID).then(() => {
                        var _a;
                        qcms.save();
                        this.emptyQCMQuestionsList();
                        (_a = document.getElementById('btn-qcm')) === null || _a === void 0 ? void 0 : _a.click();
                    }).catch(err => { console.error('Erreur de suppression de QCM', err); });
                }
            }
        }
    },
    async QCMCamOptions(groups, qcms) {
        document.querySelectorAll('.tab').forEach(el => {
            el.classList.add('is-hidden');
        });
        const $selectCameraChoice = document.getElementById('selectCameraChoice');
        utils.DOM.removeClass('QCMCamShow', 'is-hidden');
        const groupContainer = utils.DOM.getById('participant-list');
        if (groupContainer !== null)
            groupContainer.innerHTML = '';
        utils.DOM.addClass('qm-diaporama-selection', 'is-active');
        await camera.detect().then((data) => {
            if ($selectCameraChoice !== null) {
                $selectCameraChoice.innerHTML = '<option value="-1">Pas de caméra</option>';
                if (typeof data !== 'string') {
                    data.forEach(element => {
                        const option = utils.DOM.createOption({ text: element[1], value: String(element[2]) });
                        $selectCameraChoice.appendChild(option);
                    });
                }
                else {
                    alert(data);
                }
                $selectCameraChoice.onchange = () => {
                    camera.setSource(Number($selectCameraChoice.value));
                    const $cameraVideo = document.getElementById('videotest');
                    if ($cameraVideo !== null) {
                        camera.start($cameraVideo);
                    }
                };
            }
        });
        const promises = [
            storage.db.get('store_data', 'QCMCamlatestSelectedGroup'),
            storage.db.get('store_data', 'QCMCamlatestSelectedQCM')
        ];
        Promise.all(promises).then((values) => {
            const latestSelectedGroup = values[0].data;
            const latestSelectedQCM = values[1].data;
            const $selectGroup = utils.DOM.getById('select-group-choice');
            const $selectQCM = utils.DOM.getById('select-qcm-choice');
            if ($selectGroup !== null && $selectQCM !== null) {
                $selectGroup.innerHTML = '';
                $selectQCM.innerHTML = '';
                for (const group of groups) {
                    const option = utils.DOM.createOption({ value: group.name, text: group.name });
                    if (latestSelectedGroup === group.name)
                        option.selected = true;
                    option.onclick = () => { storage.db.put('store_data', { uid: 'QCMCamlatestSelectedGroup', data: group.name }); };
                    $selectGroup.appendChild(option);
                }
                for (const qcm of qcms.list) {
                    const option = utils.DOM.createOption({ value: qcm[0], text: qcm[1] });
                    if (latestSelectedQCM === qcm[0])
                        option.selected = true;
                    option.onclick = () => { storage.db.put('store_data', { uid: 'QCMCamlatestSelectedQCM', data: qcm[0] }); };
                    $selectQCM.appendChild(option);
                }
            }
        }).catch(error => {
            console.log(error);
            const $selectGroup = utils.DOM.getById('select-group-choice');
            const $selectQCM = utils.DOM.getById('select-qcm-choice');
            if ($selectGroup !== null && $selectQCM !== null) {
                $selectGroup.innerHTML = '';
                $selectQCM.innerHTML = '';
                for (const group of groups) {
                    const option = utils.DOM.createOption({ value: group.name, text: group.name });
                    option.onclick = () => { storage.db.put('store_data', { uid: 'QCMCamlatestSelectedGroup', data: group.name }); };
                    $selectGroup.appendChild(option);
                }
                for (const qcm of qcms.list) {
                    const option = utils.DOM.createOption({ value: qcm[0], text: qcm[1] });
                    option.onclick = () => { storage.db.put('store_data', { uid: 'QCMCamlatestSelectedQCM', data: qcm[0] }); };
                    $selectQCM.appendChild(option);
                }
            }
        });
    },
    hideQCMCamShow() {
        utils.DOM.addClass('QCMCamShow', 'is-hidden');
        const qcmContainer = utils.DOM.getById('qcm-container');
        if (qcmContainer !== null)
            qcmContainer.innerHTML = '';
    },
    startDetection() {
        votes.setQuestion(currentQuestionIndex - 1, currentQuestions[currentQuestionIndex - 1]);
        utils.DOM.removeClass('cameraCopy', 'inactiv');
        if (tictoc !== null) {
            clearInterval(tictoc);
            tictoc = null;
        }
        tictoc = setInterval(() => {
            const mks = detection.detect();
            if (utils.object.getLength(mks) > 0 && mks !== undefined) {
                votes.analyseAnswers(mks);
                this.slideMarkerSetAnswerState();
            }
        }, 97);
    },
    stopDetection() {
        detection.stop();
        utils.DOM.addClass('cameraCopy', 'inactiv');
        if (tictoc !== null)
            clearInterval(tictoc);
        tictoc = null;
        localStorage.setItem('votes', JSON.stringify(votes));
    },
    startQCM(groups) {
        const selectGroup = utils.DOM.getById('select-group-choice');
        const selectQCM = utils.DOM.getById('select-qcm-choice');
        dectectionWithCamera = false;
        if (camera.isReady) {
            const videoElement = utils.DOM.getById('videotest');
            dectectionWithCamera = detection.start(videoElement);
        }
        let group, group2;
        const qcmIds = [];
        const groupIds = [];
        if (selectGroup !== null) {
            for (const option of selectGroup.options) {
                if (option.selected) {
                    groupIds.push(option.value);
                }
            }
            if (groupIds.length > 2) {
                alert('Trop de groupes sélectionnés');
                return;
            }
            else {
                if (groupIds[0] !== undefined) {
                    group = Group.getGroupByName(groupIds[0], groups);
                }
                if (groupIds[1] !== undefined) {
                    group2 = Group.getGroupByName(groupIds[1], groups);
                }
            }
        }
        if (selectQCM !== null) {
            for (const option of selectQCM.options) {
                if (option.selected) {
                    qcmIds.push(option.value);
                }
            }
            if (qcmIds.length > 2) {
                alert('Trop de qcm sélectionnés');
                return;
            }
        }
        if (qcmIds[0] !== undefined) {
            utils.DOM.removeClass('QCMCamShow', 'double');
            const getqcm = Qcm.load(qcmIds[0]);
            // TODO : deux qcm possibles, en parallèle
            if (getqcm !== undefined) {
                getqcm.then(qcm => {
                    currentQcm = qcm;
                    currentQuestionIndex = 1;
                    qcm.loadQuestions().then(questions => {
                        currentQuestions = questions;
                        this.slidePopulate(questions);
                        // démarrer la détection ne peut commencer avant
                        if (dectectionWithCamera)
                            this.startDetection();
                    }).catch(err => { console.error('Erreur de chargement des questions.', err); });
                }).catch(() => {
                    return false;
                });
            }
            votes = new Votes();
        }
        if (qcmIds[1] !== undefined) {
            utils.DOM.addClass('QCMCamShow', 'double');
            const getqcm = Qcm.load(qcmIds[1]);
            // TODO : deux qcm possibles, en parallèle
            if (getqcm !== undefined) {
                getqcm.then(qcm => {
                    currentQcm = qcm;
                    currentQuestionIndex = 1;
                    qcm.loadQuestions().then(questions => {
                        currentQuestions2 = questions;
                        this.slidePopulate(questions, '0');
                        // démarrer la détection ne peut commencer avant
                    }).catch(err => { console.error('Erreur de chargement des questions.', err); });
                }).catch(() => {
                    return false;
                });
            }
            votes2 = new Votes();
        }
        if (group !== undefined) {
            this.slideGroupPopulate(group);
            this.slideMarkersReset();
        }
        if (group2 !== undefined) {
            this.slideGroupPopulate(group2, '0');
            this.slideMarkersReset('0');
        }
        utils.DOM.removeClass('qm-diaporama-selection', 'is-active');
    },
    slidePopulate(questions, second = '') {
        const qcmContainer = utils.DOM.getById('qcm-container' + second);
        if (qcmContainer !== null) {
            qcmContainer.innerHTML = '';
        }
        for (const [index, question] of questions.entries()) {
            let defaultClass = 'question minus100';
            if (index === 0)
                defaultClass = 'question slidein';
            const questionContainer = utils.DOM.create('div', { id: 'questionContainer' + String(index), class: defaultClass });
            if (!isNaN(question.textSize))
                questionContainer.style.fontSize = String(question.textSize) + 'em';
            if (question.displayMode !== 'classic')
                questionContainer.classList.add(question.displayMode);
            const questionHeader = utils.DOM.create('header', { class: 'question-content ' + question.type });
            questionHeader.innerHTML = question.content;
            const answersContainer = utils.DOM.create('ol', { class: 'answers ' + question.type });
            const answersList = [...question.answers];
            if (question.shuffleMode)
                utils.array.shuffle(answersList);
            for (const answer of answersList) {
                const answerContent = utils.DOM.create('li', { class: 'answer ' + question.type });
                answerContent.innerHTML = answer.content;
                if (answer.isCorrect) {
                    answerContent.classList.add('is-correct');
                }
                answersContainer.appendChild(answerContent);
            }
            questionContainer.appendChild(questionHeader);
            questionContainer.appendChild(answersContainer);
            qcmContainer === null || qcmContainer === void 0 ? void 0 : qcmContainer.appendChild(questionContainer);
        }
        this.renderLatex('qcm-container' + second);
        const fin = utils.DOM.create('div', { id: 'slideEnd', class: 'question fin minus100' });
        fin.innerHTML = 'FIN';
        qcmContainer === null || qcmContainer === void 0 ? void 0 : qcmContainer.appendChild(fin);
        this.setQCMQuestionFontSize();
    },
    slideGroupPopulate(group, second = '') {
        const groupContainer = utils.DOM.getById('participant-list' + second);
        if (groupContainer !== null) {
            if (second !== '')
                groupContainer.classList.remove('is-hidden');
            currentGroup = group;
            for (const [index, student] of group.students.entries()) {
                const studentContainer = utils.DOM.create('article', { id: 'studentContainer' + String(index), class: 'student' });
                const studentMarker = utils.DOM.create('div', { id: 'marker' + String(student.markerId), class: 'markerid', text: String(student.markerId) });
                const studentName = utils.DOM.create('div', { class: 'studentname', text: (student.firstname + ' ' + student.name).trim() });
                studentContainer.appendChild(studentMarker);
                studentContainer.appendChild(studentName);
                groupContainer.appendChild(studentContainer);
            }
        }
    },
    slideMarkersReset(second = '') {
        document.querySelectorAll('#participant-list' + second + ' .markerid').forEach(el => {
            el.className = 'markerid';
        });
    },
    slideMarkerSetAnswerState() {
        for (const id in votes.markersAnswers) {
            const answer = votes.markersAnswers[id][currentQuestionIndex - 1];
            if (answer !== undefined) {
                const lastVote = answer.history[answer.history.length - 1];
                if (lastVote === undefined)
                    continue;
                const marker = utils.DOM.getById('marker' + id);
                if (marker !== null) {
                    if (votes.markersAnswers[id][currentQuestionIndex - 1].value.length > 0) {
                        utils.DOM.addClass('marker' + id, 'hasVoted');
                    }
                    if (answer.history.length > 1 && marker.dataset.vote !== lastVote[0]) {
                        let classVote = ('addVote');
                        if (lastVote[1] === '-')
                            classVote = 'removeVote';
                        utils.DOM.addClass('marker' + id, classVote);
                        setTimeout(() => { utils.DOM.removeClass('marker' + id, classVote); }, 3000);
                    }
                    marker.dataset.vote = lastVote[0];
                }
            }
        }
    },
    nextQuestion() {
        if (currentQcm !== undefined) {
            if (currentQcm.questionsList.length > currentQuestionIndex) {
                const slide0 = document.querySelector('#qcm-container .question:nth-child(' + String(currentQuestionIndex) + ')');
                if (slide0 !== null) {
                    slide0.classList.remove('slidein');
                    slide0.classList.add('slideout');
                }
                const slide1 = document.querySelector('#qcm-container .question:nth-child(' + String(currentQuestionIndex + 1) + ')');
                if (slide1 !== null) {
                    slide1.classList.remove('minus100');
                    slide1.classList.add('slidein');
                }
                currentQuestionIndex++;
                this.slideMarkersReset();
                if (dectectionWithCamera)
                    this.startDetection();
            }
            else {
                if (dectectionWithCamera)
                    this.stopDetection();
                const slide0 = document.querySelector('#qcm-container .question:nth-child(' + String(currentQuestionIndex) + ')');
                if (slide0 !== null) {
                    slide0.classList.remove('slidein');
                    slide0.classList.add('slideout', 'minus100');
                }
                const slideEnd = document.getElementById('slideEnd');
                slideEnd === null || slideEnd === void 0 ? void 0 : slideEnd.classList.remove('minus100');
                slideEnd === null || slideEnd === void 0 ? void 0 : slideEnd.classList.add('slidein');
            }
        }
    },
    showGoodAnswer() {
        if (currentQcm !== undefined && currentQuestionIndex > 0) {
            const slide = document.querySelector('#questionContainer' + String(currentQuestionIndex - 1));
            if (slide !== null) {
                slide.classList.toggle('showCorrectAnswers');
            }
        }
    },
    renderLatex(eltId) {
        const elTex = document.querySelectorAll('#' + eltId + ' .math-tex');
        let Tex = '';
        for (const texElement of elTex) {
            if (texElement.querySelector('span.katex') !== null) {
                const annotation = texElement.querySelector('annotation');
                if (annotation !== null)
                    Tex = utils.text.decodeHtmlEntity(annotation.innerHTML.trim());
            }
            else {
                Tex = utils.text.decodeHtmlEntity(texElement.innerHTML.trim());
            }
            Tex = Tex.replace(/\\[()]/g, '');
            try {
                katex.render(Tex, texElement, {
                    throwOnError: false,
                    errorColor: '#FFF'
                });
            }
            catch (err) {
                // eslint-disable-next-line @typescript-eslint/restrict-plus-operands
                texElement.innerHTML = err + ' erreur de rendu avec ' + Tex;
            }
        }
    },
    createSelect(list, selected) {
        const dom = utils.DOM.create('select');
        for (const value of list) {
            const option = utils.DOM.createOption({ value: String(value), text: String(value) });
            if (value === selected) {
                option.selected = true;
            }
            dom.appendChild(option);
        }
        return dom;
    },
    createGroupCheckList(student, groups) {
        const dom = utils.DOM.create('div', { class: 'group-checklist field' });
        for (const group of groups) {
            const checkbox = utils.DOM.createInput({ type: 'checkbox', id: 'check' + group.name, value: group.name, class: 'is-checkradio' });
            if (student.groups.includes(group.name))
                checkbox.checked = true;
            const label = utils.DOM.create('label', { text: group.name });
            label.htmlFor = 'check' + group.name;
            dom.appendChild(checkbox);
            dom.appendChild(label);
            checkbox.onclick = () => {
                if (checkbox.checked) {
                    student.addToGroup(group.name);
                    group.students.push(student);
                }
                else {
                    student.removeFromGroup(group.name);
                    group.removeStudent(student);
                }
            };
        }
        return dom;
    },
    setQuestionFontSize() {
        const questionsContainer = document.querySelector('#questions-list > .container');
        if (questionsContainer !== null) {
            const width = questionsContainer.getBoundingClientRect().width;
            const pixelSize = width / textToQuestionWidthFactor;
            questionsContainer.style.fontSize = String(pixelSize) + 'px';
            utils.image.defaultPixelSize = pixelSize;
        }
    },
    setQCMQuestionFontSize() {
        let questionsContainer = document.querySelector('#qcm-container');
        if (questionsContainer !== null) {
            const boundingBox = questionsContainer.getBoundingClientRect();
            const width = Math.min(boundingBox.width - 40, (boundingBox.height - 60) * 4 / 3);
            questionsContainer.style.fontSize = String(width / textToQuestionWidthFactor) + 'px';
        }
        questionsContainer = document.querySelector('#qcm-container0');
        if (questionsContainer !== null) {
            const boundingBox = questionsContainer.getBoundingClientRect();
            const width = Math.min(boundingBox.width - 40, (boundingBox.height - 60) * 4 / 3);
            questionsContainer.style.fontSize = String(width / textToQuestionWidthFactor) + 'px';
        }
    },
    setQCMCardsFontSize() {
        const questionContainers = document.querySelectorAll('#qcms-list .question-container');
        for (const questionContainer of questionContainers) {
            const width = questionContainer.getBoundingClientRect().width;
            const pixelSize = width / textToQuestionWidthFactor;
            questionContainer.style.fontSize = String(pixelSize) + 'px';
            utils.image.defaultPixelSize = pixelSize;
        }
    },
    createQcmCard(qcms, index, question) {
        const id = qcms.list[index][0];
        const title = qcms.list[index][1];
        const article = utils.DOM.create('article', { class: 'card m-4' });
        const divMedia = utils.DOM.create('div', { class: 'media mb-4' });
        const divMediaLeft = utils.DOM.create('div', { class: 'media-left' });
        const iconMedia = utils.DOM.create('i', { class: 'ri-file-line title is-3' });
        divMediaLeft.appendChild(iconMedia);
        divMedia.appendChild(divMediaLeft);
        const divMediaContent = utils.DOM.create('div', { class: 'media-content' });
        const paragraphTitle = utils.DOM.create('p', { class: 'title', text: title });
        divMediaContent.appendChild(paragraphTitle);
        const paragraphSubtitle = utils.DOM.create('p', { class: 'subtitle', text: 'mots clé' });
        divMediaContent.appendChild(paragraphSubtitle);
        divMedia.appendChild(divMediaContent);
        article.appendChild(divMedia);
        const divContent = utils.DOM.create('div', { class: 'card-content p-4' });
        const divQuestionContainer = utils.DOM.create('div', { class: 'question-container' });
        divContent.appendChild(divQuestionContainer);
        const divQuestion = utils.DOM.create('div', { class: 'question' });
        if (question !== undefined) {
            if (!isNaN(question.textSize))
                divQuestion.style.fontSize = String(question.textSize) + 'em';
            if (question.displayMode !== 'classic')
                divQuestion.classList.add(question.displayMode);
            const questionHeader = utils.DOM.create('header', { class: 'question-content ' + question.type });
            questionHeader.innerHTML = question.content;
            const answersContainer = utils.DOM.create('ol', { class: 'answers ' + question.type });
            const answersList = [...question.answers];
            if (question.shuffleMode)
                utils.array.shuffle(answersList);
            for (const answer of answersList) {
                const answerContent = utils.DOM.create('li', { class: 'answer ' + question.type });
                answerContent.innerHTML = answer.content;
                if (answer.isCorrect) {
                    answerContent.classList.add('is-correct');
                }
                answersContainer.appendChild(answerContent);
            }
            divQuestion.appendChild(questionHeader);
            divQuestion.appendChild(answersContainer);
        }
        divQuestionContainer.appendChild(divQuestion);
        article.appendChild(divContent);
        const footer = utils.DOM.create('footer', { class: 'card-footer' });
        const footerEdit = utils.DOM.createAnchor({ class: 'card-footer-item' });
        footerEdit.innerHTML = '<i class="ri-edit-line"></i>';
        footerEdit.onclick = () => {
            Qcm.load(id).then(e => {
                storage.db.put('store_data', { uid: 'QCMCamlatestSelectedQCM', data: id });
                display.QCMQuestionsList(title, e, qcms, index);
            })
                .catch((e) => {
                alert('Le QCM n\'est pas disponible dans la base');
                if (qcms.removeQcmReference(index))
                    this.QCMList(qcms);
            });
        };
        footer.appendChild(footerEdit);
        const footerCopy = utils.DOM.createAnchor({ class: 'card-footer-item' });
        footerCopy.innerHTML = '<i class="ri-file-copy-line"></i>';
        footerCopy.onclick = () => {
            Qcm.load(id).then(qcm => {
                qcm.copy().then(newQcm => {
                    newQcm.save();
                    qcms.list.push([newQcm.id, newQcm.name, newQcm.questionsList[0]]);
                    qcms.save();
                    this.QCMList(qcms);
                }).catch(err => { console.error('Errur de copie', err); });
            })
                .catch(() => { return false; });
        };
        footer.appendChild(footerCopy);
        const footerDownload = utils.DOM.createAnchor({ class: 'card-footer-item' });
        footerDownload.innerHTML = '<i class="ri-file-download-line"></i>';
        footerDownload.onclick = async () => {
            const qcm = await Qcm.load(id);
            const content = await qcm.export();
            const blob = new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' });
            try {
                utils.file.download(blob, qcm.name + '.txt');
            }
            catch (err) {
                console.warn('oupsi export qcm !', err);
            }
        };
        footer.appendChild(footerDownload);
        const footerDelete = utils.DOM.createAnchor({ class: 'card-footer-item' });
        footerDelete.innerHTML = '<i class="ri-delete-bin-line"></i>';
        footerDelete.onclick = async () => {
            if (confirm('Vous allez supprimer le qcm \n' + title + '\nConfirmez-vous ?')) {
                await qcms.deleteQcmById(id);
                qcms.save();
                this.QCMList(qcms);
            }
        };
        footer.appendChild(footerDelete);
        article.appendChild(footer);
        return article;
    }
    /* ,
    peerConnected: function () {
      utils.DOM.addClass('btnportable', 'is-hidden')
      utils.DOM.removeClass('btnstopportable', 'is-hidden')
    },
    connectedMessage: function () {
      utils.DOM.text('cameras-list', language.dictionary.messages.connexionestablished)
      utils.DOM.removeClass('qrious', 'montre')
      utils.DOM.addClass('qrious', 'cache')
      // on enlève le cache gris des question si présent
      // diaporama.toggleCacheQuestions(true)
    },
    showQRCode: function (peerId: string): void {
      // do nothing now
    }*/
};
export { display as default };
