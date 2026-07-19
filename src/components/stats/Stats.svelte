<script lang="ts">
  import { onMount } from 'svelte'
  import utils from '../../lib/ts/services/utils'
  import storage, { type StoreSessions } from '../../lib/ts/services/storage'
  import Qcm from '../../lib/ts/models/qcm'
  import Session from '../../lib/ts/models/session'
  import Group from '../../lib/ts/models/group'
  import SectionModel from '../../lib/ts/models/section'
  import type Student from '../../lib/ts/models/student'
  import type Question from '../../lib/ts/models/question'
  import { groups, pendingStatsSessionId } from '../../lib/ts/services/store'
  import { get } from 'svelte/store'

  let container: HTMLElement
  let scoresContainer: HTMLElement
  let groupFilter = ''
  // sessions cochées dans la liste (id de session) : alimente les actions du
  // bandeau (Exporter/Créer une note/Supprimer). Réinitialisé à chaque
  // reconstruction de la liste (changement de filtre, suppression, ...)
  const selectedSessions = new Set<number>()
  let selectedCount = 0

  interface NoteRow { studentId: number, name: string, raw: number, max: number, participated: boolean }
  let noteModalOpen = false
  let noteRows: NoteRow[] = []
  let noteRawMax = 0
  let noteTarget = 20
  let noteGroupLabel = ''

  // Forme réellement renvoyée par Dexie pour un enregistrement de session : un
  // objet simple avec les mêmes champs privés que Session, mais sans ses
  // méthodes/accesseurs (voir CLAUDE.md, section "remake()"). On y accède
  // directement plutôt que via Session.remake() : plus léger (pas besoin
  // d'hydrater groupes/étudiants juste pour un libellé), et cohérent avec le
  // reste de ce fichier.
  interface RawSessionData {
    _date: number
    _groups: number[][]
    _qcms: string[][]
  }

  onMount(() => {
    statisticsDisplay()
  })

  // "N°/A" (ou "N°/B") si le groupe complet a été partagé en sous-groupes pour cette session
  async function groupLabel (groupIds: number[], students1: number[], students2: number[]): Promise<{ label: string, ids: number[] }> {
    if (groupIds.length === 0) return { label: 'Groupe inconnu', ids: [] }
    if (groupIds.length === 1) {
      const group = await Group.load(groupIds[0])
      const usesSubgroups =
        (students1.length > 0 && students1.length < group.size) ||
        (students2.length > 0 && students2.length < group.size)
      return { label: group.name + (usesSubgroups ? ' (sous-groupes)' : ''), ids: [groupIds[0]] }
    }
    const names: string[] = []
    for (const id of groupIds) {
      const group = await Group.load(id)
      names.push(group.name)
    }
    return { label: names.join(' / '), ids: groupIds }
  }

  async function qcmLabel (qcmIds: string[]): Promise<{ names: string, sectionName: string }> {
    if (qcmIds.length === 0) return { names: '', sectionName: '' }
    const sections = await SectionModel.loadAll()
    const names: string[] = []
    let sectionName = ''
    for (const [index, qcmId] of qcmIds.entries()) {
      const qcm = await Qcm.load(Number(qcmId))
      names.push(qcm.name)
      if (index === 0) {
        const section = sections.find(s => s.id === qcm.sectionId)
        sectionName = section !== undefined ? section.name : 'Sans section'
      }
    }
    return { names: names.join(', '), sectionName }
  }

  // eslint-disable-next-line @typescript-eslint/no-misused-promises
  async function statisticsDisplay () {
    // Affiche la liste des sessions enregistrées (le filtre par groupe est géré
    // dans le template, réactif à $groups, pour ne pas dépendre de l'ordre de
    // chargement entre le store et ce composant).
    // Rendu en grille CSS (div) plutôt qu'en <table> : le layout <table> se
    // révèle incohérent entre la ligne d'en-tête et les lignes de données ici
    // (même avec table-layout: fixed), la grille CSS est prévisible.
    container.innerHTML = ''
    selectedSessions.clear()
    selectedCount = 0
    const $list = utils.DOM.create('div', { class: 'stats-session-list' })
    container.appendChild($list)
    const $headerRow = utils.DOM.create('div', { class: 'stats-session-row stats-session-header' })
    $list.appendChild($headerRow)
    const $selectAllCell = utils.DOM.create('div')
    const $selectAll = utils.DOM.createInput({ type: 'checkbox', title: 'Tout sélectionner' })
    $selectAllCell.appendChild($selectAll)
    $headerRow.appendChild($selectAllCell)
    $selectAll.onchange = () => {
      $list.querySelectorAll<HTMLInputElement>('.stats-session-row:not(.stats-session-header) input[type=checkbox]').forEach($cb => {
        $cb.checked = $selectAll.checked
        const id = Number($cb.dataset.sessionId)
        if ($selectAll.checked) selectedSessions.add(id)
        else selectedSessions.delete(id)
      })
      selectedCount = selectedSessions.size
    }
    for (const label of ['N°', 'Date', 'Groupe', 'Section', 'QCM', '']) {
      $headerRow.appendChild(utils.DOM.create('div', { text: label }))
    }
    // session à ouvrir directement une fois la liste construite (posée par
    // Show.svelte, bouton "Voir les scores" sur la diapo FIN) - lue puis
    // aussitôt vidée, cf pendingStatsSessionId dans store.ts
    const targetSessionId = get(pendingStatsSessionId)
    if (targetSessionId !== undefined) pendingStatsSessionId.set(undefined)
    let $targetRow: HTMLElement | undefined
    if (storage.isAvailable()) {
      storage.db.store_sessions.toArray()
        .then(async (entries: StoreSessions[]) => {
          for (const entry of entries) {
            // entry.uid n'est marqué optionnel dans StoreSessions que pour le cas
            // "pas encore enregistré" ; ici on relit des enregistrements déjà
            // persistés, il est toujours défini.
            const sessionId = entry.uid as number
            const data = entry.data as unknown as RawSessionData
            const groupIds: number[] = data._groups[0] ?? []
            const students1: number[] = data._groups[1] ?? []
            const students2: number[] = data._groups[2] ?? []
            const group = await groupLabel(groupIds, students1, students2)
            if (groupFilter !== '' && !group.ids.includes(Number(groupFilter))) continue
            const qcmIds = data._qcms[0] ?? []
            const qcm = await qcmLabel(qcmIds)
            const $row = utils.DOM.create('div', { class: 'stats-session-row list-item pointer' })
            $list.appendChild($row)
            if (sessionId === targetSessionId) $targetRow = $row
            const $checkboxCell = utils.DOM.create('div')
            const $checkbox = utils.DOM.createInput({ type: 'checkbox' })
            $checkbox.dataset.sessionId = String(sessionId)
            $checkbox.onclick = (evt: Event) => { evt.stopPropagation() }
            $checkbox.onchange = () => {
              if ($checkbox.checked) selectedSessions.add(sessionId)
              else selectedSessions.delete(sessionId)
              selectedCount = selectedSessions.size
            }
            $checkboxCell.appendChild($checkbox)
            $row.appendChild($checkboxCell)
            $row.appendChild(utils.DOM.create('div', { text: String(sessionId) }))
            $row.appendChild(utils.DOM.create('div', { text: new Date(data._date).toLocaleString() }))
            $row.appendChild(utils.DOM.create('div', { text: group.label }))
            $row.appendChild(utils.DOM.create('div', { text: qcm.sectionName }))
            $row.appendChild(utils.DOM.create('div', { text: qcm.names }))
            const $actions = utils.DOM.create('div', { class: 'stats-session-actions' })
            $row.appendChild($actions)
            $row.onclick = async () => {
              sessionStatistics(sessionId, 'dom').then((node: string) => {
                if (node === undefined) return
                scoresContainer.innerHTML = node
              })
              unActiveResultList($row)
            }
            const $btnExport = utils.DOM.createButton({ class: 'btn-export', html: '<i class="ri-download-line"></i>', title: 'Exporter pour tableur' })
            $actions.appendChild($btnExport)
            $btnExport.onclick = async (evt: Event) => {
              // prevent bubbling
              evt.stopPropagation()
              const text = await sessionStatistics(sessionId, 'csv') as string
              exportSession(text, sessionId)
            }
            const $suppress = utils.DOM.create('div', { class: 'btn-close', text: 'X', title: 'Supprimer la session' })
            $actions.appendChild($suppress)
            $suppress.onclick = async (evt: Event) => {
              // prevent bubbling
              evt.stopPropagation()
              if (confirm('Voulez-vous supprimer la session ' + sessionId + ' ?')) {
                await storage.db.store_sessions.delete(sessionId)
                // la session supprimée peut être celle dont les stats sont affichées : on vide
                scoresContainer.innerHTML = ''
                statisticsDisplay()
              }
            }
          }
          if ($targetRow !== undefined) {
            sessionStatistics(targetSessionId as number, 'dom').then((node: string) => {
              if (node === undefined) return
              scoresContainer.innerHTML = node
            })
            unActiveResultList($targetRow)
          }
        }).catch((error: any) => { console.error('Problème chargement des sessions.', error) })
    }
  }
  function unActiveResultList(elementToActive: HTMLElement): void {
    const $lis = document.querySelectorAll('.list-item')
    for (const $li of $lis) {
      $li.classList.remove('is-active')
    }
    elementToActive.classList.add('is-active')
  }
  /*
  function questionStatistics (index, container, question?): void {
    // Affiche les stats pour la question en cours
    // récupère les réponses fournies pour la question
    const stats = votes.getAnswersOfQuestion(index)
    if (session.mode !== 'normal') {
      // todo : make different color for stats of each vote
      const stats2 = votes2.getAnswersOfQuestion(index)
      for (const key in stats) {
        if (stats2[key] !== undefined) {
          if (stats[key] === undefined) stats[key] = 0
          stats[key] = stats[key] + stats2[key]
        }
      }
    }
    if (utils.object.getLength(stats) > 0) {
      if (container !== null) {
        const article = utils.DOM.create('article', { class: 'cell has-text-centered' })
        if (question !== undefined) {
          const divEnonce = utils.DOM.create('div')
          divEnonce.innerHTML = question.content
          article.appendChild(divEnonce)
        }
        const canvasContainer = utils.DOM.create('div', { class: 'square' })
        const canvasStats = utils.DOM.createCanvas()
        canvasContainer.appendChild(canvasStats)
        article.appendChild(canvasContainer)
        container.appendChild(article)
        const colors = ['#3e95cd', '#3e95cd', '#3e95cd', '#3e95cd']
        const colorsGoodAnswers = ['#3e95cd', '#3e95cd', '#3e95cd', '#3e95cd']
        let count = 0
        if (question === undefined) question = $currentQuestions[currentQuestionIndex - 1]
        question?.answers.forEach(answer => {
          if (answer.isCorrect) {
            colorsGoodAnswers[count] = '#adff2f'
          }
          count++
        })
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
        }
        // eslint-disable-next-line no-undef
        const chart = new Chart(canvasStats, data)
        if (chart === null) console.warn('Impossible de créer le graphique.', index + 1, question)
        const buttonShowGood = utils.DOM.createButton({ text: 'Révéler', class: 'button' })
        article.appendChild(buttonShowGood)
        buttonShowGood.onclick = () => {
          if (chart !== null) {
            chart.data.datasets[0].backgroundColor = colorsGoodAnswers
            chart.update()
          }
        }
      }
    } else {
      console.warn('questionStatistics', 'Pas de stats à afficher')
    }
  } */
  // recharge une session et reconstruit ses QCM (questions dans l'ordre joué,
  // réponses réordonnées selon le mélange effectif de la session) : logique
  // partagée par sessionStatistics (affichage/export d'une session) et
  // buildSessionBlock (export combiné de plusieurs sessions)
  async function loadSessionWithQcms (sessionId: number): Promise<{ session: Session, qcms: Qcm[] } | undefined> {
    const sess = await storage.db.store_sessions.get(sessionId)
    if (sess === undefined) return undefined
    const session = await Session.remake(sess.data)
    const qcms: Qcm[] = []
    const qcm1 = new Qcm('QCM 1', 'qcmcam2')
    qcms.push(qcm1)
    let qcm2: Qcm
    // recréation des QCM
    if (session.questions[0].length > 0) {
      for (const questionconf of session.questions[0]) {
        qcm1.questionsList.push(questionconf[0])
      }
      await qcm1.loadQuestions()
        .then(
          quests => {
            qcm1.questions = quests
            // reorder answers
            for (const [index, conf] of session.questions[0].entries()) {
              if (conf[1] === undefined) continue
              const answers = [...qcm1.questions[index].answers]
              for (let i = 0, len = answers.length; i < len; i++) {
                qcm1.questions[index].answers[conf[1].indexOf(['A', 'B', 'C', 'D'][i])] = answers[i]
              }
            }
          }
        ).catch((error: any) => {
          console.error(error)
          return ''
        })
    }
    if (session.questions[1] !== undefined && session.questions[1].length > 0) {
      qcm2 = new Qcm('QCM 2', 'qcmcam2')
      qcms.push(qcm2)
      for (const questionconf of session.questions[1]) {
        qcm2.questionsList.push(questionconf[0])
      }
      await qcm2.loadQuestions()
        .then(
          async quests => {
            qcm2.questions = quests
            // reorder answers as in conf
            for (const [index, conf] of session.questions[1].entries()) {
              if (conf[1] === undefined) continue
              const answers = [...qcm1.questions[index].answers]
              for (let i = 0, len = answers.length; i < len; i++) {
                qcm2.questions[index].answers[conf[1].indexOf(['A', 'B', 'C', 'D'][i])] = answers[i]
              }
            }
          })
        .catch((error: any) => {
          console.error(error)
          return ''
        })
    }
    return { session, qcms }
  }
  // score brut (nombre de bonnes réponses) d'un élève sur un jeu de questions donné
  function computeScore (student: Student, results: Array<[number, number, string]> | undefined, questions: Question[]): number {
    if (results === undefined) return 0
    const resultOfStudent = results.filter(result => result[1] === student.id)
    let score = 0
    for (let id = 0; id < questions.length; id++) {
      const answerOfStudent = resultOfStudent.filter(result => result[0] === id)
      if (answerOfStudent[0] === undefined) continue
      const goodAnswer = utils.numberToLetter(questions[id].getGoodAnswer()).join(',')
      if (answerOfStudent[0][2] === goodAnswer) score++
    }
    return score
  }
  async function sessionStatistics (sessionId:number, type:string): Promise<string> {
    if (sessionId === undefined) {
      console.warn('sessionStatistics', 'sessionId is undefined')
      return ''
    }
    let container : HTMLElement | string
    if (type === 'dom') {
      container = document.createElement('div')
    } else {
      container = ''
    }
    const loaded = await loadSessionWithQcms(sessionId)
    if (loaded !== undefined) {
      const { session, qcms } = loaded
      if (typeof container !== 'string') {
        container.appendChild(utils.DOM.create('h2', { text: 'QCM ' + String(session.mode), class: 'title' }))
      }
      if (session !== undefined) {
        // il peut y avoir deux groupes
        for (const [index, group] of session.constructedGroups.entries()) {
          const scores = []
          const qcm = qcms[index] ?? qcms[0]
          // Affiche les stats pour le groupe
          if (typeof container !== 'string') {
            const table = utils.DOM.create('table')
            container.appendChild(table)
            const tr = utils.DOM.create('tr')
            table.appendChild(tr)
            tr.appendChild(utils.DOM.create('th', { text: 'Participant' }))
            // colonnes pour les questions
            for (let id = 0; id < qcm.questionsList.length; id++) {
              tr.appendChild(utils.DOM.create('th', { text: 'Q' + String(id + 1) }))
            }
            tr.appendChild(utils.DOM.create('th', { text: 'Scores' }))
            // ligne des bonnes réponses
            const tr2 = utils.DOM.create('tr')
            table.appendChild(tr2)
            tr2.appendChild(utils.DOM.create('td', { text: 'Bonnes réponses' }))
            for (let i = 0; i < qcm.questions.length; i++) {
              const goodAns = utils.numberToLetter(qcm.questions[i].getGoodAnswer()).join(',')
              tr2.appendChild(utils.DOM.create('td', { text: goodAns ?? 'N/A' }))
            }
            tr2.appendChild(utils.DOM.create('td', { text: '--', id: 'gp-score'+index }))
            for (const key in group.students) {
              const result = studentStatistics(group.students[key], session.results[index], qcm.questions)
              table.appendChild(result[0])
              scores.push(result[1])
            }
            container.appendChild(table);
            (table.querySelector('#gp-score'+index) as HTMLElement).innerText = String(scores.reduce((a, b) => a + b, 0))
          } else {
            container += 'Participant'
            for (let id = 0; id < qcm.questionsList.length; id++) {
              container += '\tQ' + String(id + 1)
            }
            container += '\tScores\nBonnes réponses'
            for (let i = 0; i < qcm.questions.length; i++) {
              const goodAns = utils.numberToLetter(qcm.questions[i].getGoodAnswer()).join(',')
              container += '\t' + (goodAns ?? 'N/A')
            }
            container += '\t--'
            for (const key in group.students) {
              container += '\n' + studentStatistics(group.students[key], session.results[index], qcm.questions)[0].innerText
            }
          }
        }
        if (typeof container !== 'string') {
          return container.innerHTML
        } else {
          return container
        }
      }
    }
    return ''
  }
  function exportSession (data: string, uid: number): void {
    // export as CSV file
    const blob = new Blob([data], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.setAttribute('href', url)
    link.setAttribute('download', 'Session-' + uid + '-resultats.csv')
    link.click()
  }
  function studentStatistics (student: Student, results: Array<[number, number, string]> | undefined, questions: Question[]): [HTMLElement, number] {
    const tr = utils.DOM.create('tr')
    const td = utils.DOM.create('td', { text: student.firstname + ' ' + student.name })
    if (results === undefined) {
      // console.warn('studentStatistics', 'results is undefined')
      tr.innerHTML += '<td>' + student.firstname + ' ' + student.name + '</td><td>-</td>'.repeat(questions.length + 1)
      return [tr,0]
    }
    const resultOfStudent = results.filter(result => result[1] === student.id)
    tr.appendChild(td)
    let score = 0
    for (let id = 0; id < questions.length; id++) {
      const td2 = utils.DOM.create('td')
      const answerOfStudent = resultOfStudent.filter(result => result[0] === id)
      if (answerOfStudent[0] !== undefined) {
        const goodAnswer = utils.numberToLetter(questions[id].getGoodAnswer()).join(',')
        if (answerOfStudent[0][2] === goodAnswer) {
          score++
          td2.classList.add('good')
        }
        td2.innerHTML = answerOfStudent[0][2]
      } else {
        td2.innerHTML = '-'
      }
      tr.appendChild(td2)
    }
    const td3 = utils.DOM.create('td', { text: String(score) + '/' + String(questions.length) })
    tr.appendChild(td3)
    return [tr, score]
  }
  function csvEscape (cell: string): string {
    if (/["\n\r,]/.test(cell)) {
      return '"' + cell.replace(/"/g, '""') + '"'
    }
    return cell
  }
  function downloadCsv (text: string, filename: string): void {
    // BOM en tête pour qu'Excel détecte l'UTF-8 (accents des noms/QCM)
    const blob = new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.setAttribute('href', url)
    link.setAttribute('download', filename)
    link.click()
    URL.revokeObjectURL(url)
  }
  // construit le bloc (lignes/colonnes) d'une session pour l'export combiné :
  // un petit en-tête d'identification puis, par groupe joué (double/duel),
  // le même tableau Participant/Q.../Scores que sessionStatistics
  async function buildSessionBlock (sessionId: number): Promise<string[][]> {
    const rows: string[][] = []
    const entry = await storage.db.store_sessions.get(sessionId)
    const loaded = await loadSessionWithQcms(sessionId)
    if (entry === undefined || loaded === undefined) {
      rows.push(['Session ' + String(sessionId) + ' introuvable'])
      return rows
    }
    const { session, qcms } = loaded
    const data = entry.data as unknown as RawSessionData
    const group = await groupLabel(data._groups[0] ?? [], data._groups[1] ?? [], data._groups[2] ?? [])
    const qcm = await qcmLabel(data._qcms[0] ?? [])
    rows.push(['Session ' + String(sessionId)])
    rows.push(['Date', new Date(data._date).toLocaleString()])
    rows.push(['Groupe', group.label])
    rows.push(['QCM', qcm.names])
    for (const [index, cGroup] of session.constructedGroups.entries()) {
      const sideQcm = qcms[index] ?? qcms[0]
      const header = ['Participant']
      for (let id = 0; id < sideQcm.questionsList.length; id++) header.push('Q' + String(id + 1))
      header.push('Scores')
      rows.push(header)
      const goodRow = ['Bonnes réponses']
      for (let i = 0; i < sideQcm.questions.length; i++) {
        goodRow.push(utils.numberToLetter(sideQcm.questions[i].getGoodAnswer()).join(',') || 'N/A')
      }
      goodRow.push('--')
      rows.push(goodRow)
      const results = session.results[index]
      for (const key in cGroup.students) {
        const student = cGroup.students[key]
        const resultOfStudent = (results ?? []).filter(r => r[1] === student.id)
        const studentRow = [student.firstname + ' ' + student.name]
        for (let id = 0; id < sideQcm.questions.length; id++) {
          const answer = resultOfStudent.find(r => r[0] === id)
          studentRow.push(answer !== undefined ? answer[2] : '-')
        }
        const score = computeScore(student, results, sideQcm.questions)
        studentRow.push(String(score) + '/' + String(sideQcm.questions.length))
        rows.push(studentRow)
      }
    }
    return rows
  }
  // exporte toutes les sessions cochées dans un seul fichier csv, chaque
  // session formant un bloc de colonnes séparé des autres par une colonne vide
  async function exportSelectedSessions (): Promise<void> {
    const ids = Array.from(selectedSessions).sort((a, b) => a - b)
    if (ids.length === 0) {
      alert('Sélectionnez au moins une session à exporter.')
      return
    }
    const blocks = await Promise.all(ids.map(async id => await buildSessionBlock(id)))
    const blockWidths = blocks.map(block => Math.max(1, ...block.map(row => row.length)))
    const maxRows = Math.max(...blocks.map(block => block.length))
    const combinedRows: string[] = []
    for (let r = 0; r < maxRows; r++) {
      const cells: string[] = []
      blocks.forEach((block, blockIndex) => {
        const row = block[r] ?? []
        for (let c = 0; c < blockWidths[blockIndex]; c++) {
          cells.push(csvEscape(row[c] ?? ''))
        }
        if (blockIndex < blocks.length - 1) cells.push('') // colonne séparatrice entre deux questionnaires
      })
      combinedRows.push(cells.join(','))
    }
    downloadCsv(combinedRows.join('\r\n'), (ids.length === 1 ? 'Session-' + String(ids[0]) : 'Sessions-' + ids.join('-')) + '-resultats.csv')
  }
  async function deleteSelectedSessions (): Promise<void> {
    const ids = Array.from(selectedSessions)
    if (ids.length === 0) {
      alert('Sélectionnez au moins une session à supprimer.')
      return
    }
    if (!confirm('Voulez-vous supprimer les ' + String(ids.length) + ' session(s) sélectionnée(s) ?')) return
    await storage.db.store_sessions.bulkDelete(ids)
    scoresContainer.innerHTML = ''
    statisticsDisplay()
  }
  // "Créer une note" : n'est possible que si toutes les sessions cochées
  // concernent un seul et même groupe (pas de double/duel mêlant deux
  // groupes : on ne saurait pas lequel noter) ; agrège ensuite les scores
  // bruts de chaque élève sur l'ensemble des sessions sélectionnées.
  async function openCreateNoteModal (): Promise<void> {
    const ids = Array.from(selectedSessions).sort((a, b) => a - b)
    if (ids.length === 0) {
      alert('Sélectionnez au moins une session pour créer une note.')
      return
    }
    let targetGroupId: number | undefined
    let rawMax = 0
    // un élève absent à une session (aucune réponse enregistrée pour lui, quelle
    // que soit la question) n'est compté ni au numérateur ni au dénominateur de
    // cette session : sa note est calculée proportionnellement aux seules
    // sessions où il était présent (ABS s'il n'en a suivi aucune)
    const scores = new Map<number, { name: string, raw: number, max: number, participated: boolean }>()
    for (const id of ids) {
      const entry = await storage.db.store_sessions.get(id)
      if (entry === undefined) continue
      const data = entry.data as unknown as RawSessionData
      const groupIds: number[] = data._groups[0] ?? []
      if (groupIds.length !== 1) {
        alert('La session ' + String(id) + ' concerne plusieurs groupes : sélectionnez uniquement des sessions à groupe unique pour créer une note.')
        return
      }
      if (targetGroupId === undefined) targetGroupId = groupIds[0]
      else if (targetGroupId !== groupIds[0]) {
        alert('Les sessions sélectionnées ne correspondent pas toutes au même groupe.')
        return
      }
      const loaded = await loadSessionWithQcms(id)
      if (loaded === undefined) continue
      const { session, qcms } = loaded
      const cGroup = session.constructedGroups[0]
      const qcm = qcms[0]
      if (cGroup === undefined || qcm === undefined) continue
      const sessionMax = qcm.questions.length
      rawMax += sessionMax
      const results = session.results[0] ?? []
      for (const key in cGroup.students) {
        const student = cGroup.students[key]
        const name = (student.name + ' ' + student.firstname).trim()
        const previous = scores.get(student.id) ?? { name, raw: 0, max: 0, participated: false }
        const wasPresent = results.some(r => r[1] === student.id)
        if (wasPresent) {
          previous.raw += computeScore(student, results, qcm.questions)
          previous.max += sessionMax
          previous.participated = true
        }
        scores.set(student.id, previous)
      }
    }
    if (targetGroupId === undefined) return
    const group = await Group.load(targetGroupId)
    noteGroupLabel = group.name
    noteRawMax = rawMax
    noteTarget = rawMax
    noteRows = Array.from(scores.entries())
      .map(([studentId, v]) => ({ studentId, name: v.name, raw: v.raw, max: v.max, participated: v.participated }))
      .sort((a, b) => a.name.localeCompare(b.name))
    noteModalOpen = true
  }
  function closeNoteModal (): void {
    noteModalOpen = false
  }
  function adaptedGrade (row: NoteRow): number | null {
    if (!row.participated || row.max === 0) return null
    return Math.round((row.raw / row.max) * noteTarget * 100) / 100
  }
  function downloadNoteCsv (): void {
    const rows: string[][] = [['Élève', 'Note brute', 'Note (/' + String(noteTarget) + ')']]
    for (const row of noteRows) {
      const grade = adaptedGrade(row)
      rows.push([row.name, row.participated ? String(row.raw) + '/' + String(row.max) : 'ABS', grade === null ? 'ABS' : grade.toFixed(2)])
    }
    downloadCsv(rows.map(r => r.map(csvEscape).join(',')).join('\r\n'), 'Note-' + noteGroupLabel.replace(/[^\w-]+/g, '_') + '.csv')
  }
</script>

<div class="tab">
  <h1 class="title is-3">Dernières sessions de QCM</h1>
  <div class="stats-filter">
    <label for="stats-group-filter">Filtrer par groupe : </label>
    <select id="stats-group-filter" bind:value={groupFilter} on:change={statisticsDisplay}>
      <option value="">Tous les groupes</option>
      {#each $groups as group}
        <option value={String(group.id)}>{group.name}</option>
      {/each}
    </select>
    <div class="stats-toolbar">
      <button class="button" disabled={selectedCount === 0} on:click={exportSelectedSessions}><i class="ri-download-line mr-1"></i>Exporter</button>
      <button class="button" disabled={selectedCount === 0} on:click={openCreateNoteModal}><i class="ri-file-edit-line mr-1"></i>Créer une note</button>
      <button class="button is-danger" disabled={selectedCount === 0} on:click={deleteSelectedSessions}><i class="ri-delete-bin-line mr-1"></i>Supprimer</button>
    </div>
  </div>
  <div
    bind:this={container}
    id="stats-container"
  >
  </div>
  <div bind:this={scoresContainer} id="scores-container"></div>
</div>

{#if noteModalOpen}
  <div class="modal is-active" id="qm-create-note">
    <div class="modal-background" on:click|self={closeNoteModal}></div>
    <div class="modal-card">
      <header class="modal-card-head">
        <p class="modal-card-title">Créer une note — {noteGroupLabel}</p>
        <button class="delete" aria-label="close" on:click={closeNoteModal}></button>
      </header>
      <section class="modal-card-body">
        <div class="field">
          <label class="label" for="note-target">Note sur</label>
          <input class="input" type="number" id="note-target" min="1" step="0.5" bind:value={noteTarget}>
        </div>
        <table class="table is-fullwidth is-striped">
          <thead>
            <tr>
              <th>Élève</th>
              <th>Note brute</th>
              <th>Note (/{noteTarget})</th>
            </tr>
          </thead>
          <tbody>
            {#each noteRows as row (row.studentId)}
              <tr>
                <td>{row.name}</td>
                <td>{row.participated ? row.raw + '/' + row.max : 'ABS'}</td>
                <td>{row.participated && row.max > 0 ? ((row.raw / row.max) * noteTarget).toFixed(2) : 'ABS'}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </section>
      <footer class="modal-card-foot is-justify-content-flex-end">
        <button class="button is-link" on:click={downloadNoteCsv}><i class="ri-download-line mr-2"></i>Télécharger le csv</button>
        <button class="button" on:click={closeNoteModal}>Fermer</button>
      </footer>
    </div>
  </div>
{/if}
