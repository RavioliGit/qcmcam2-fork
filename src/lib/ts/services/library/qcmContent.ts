import { compileMarkdownQcm, looksLikeMarkdownQcm, type ParsedQcm } from '../markdownQcm.js'
import { parseAikenQcm, looksLikeAiken } from '../aikenQcm.js'
import { t } from '../i18n'
import { LibraryError } from './types'

// Forme réelle d'un export qcmcam2 (voir Qcm.export()) : sérialisation
// brute des champs privés de Question/Answer, pas encore de vraies
// instances de classe — cf CLAUDE.md, note sur remake().
export interface RawAnswer { _content: string, _isCorrect: boolean }
// _shuffleMode/_multipleAnswerMode existent réellement sur le JSON produit
// (Question a bien ces champs privés, question.ts:21-22, sérialisés tels
// quels) mais restaient non déclarés ici tant que rien ne les consommait —
// facultatifs pour ne pas exiger leur présence sur d'éventuels très vieux
// exports, voir eleveQcm.ts#toEleveQuestions qui en a besoin.
export interface RawQuestion { _content: string, _displayMode: string, _answers: RawAnswer[], _shuffleMode?: boolean, _multipleAnswerMode?: boolean }
export interface RawQcmExport { qcm: { _name: string }, questions: RawQuestion[] }

// Format v1 (ancienne version de QCMCam, voir Qcm.import()/
// Question.importQcmV1 dans qcm.ts/question.ts) : PAS un tableau JSON
// classique — un objet indexé par des clés numériques successives à
// partir de "0" (`{"0": {...}, "1": {...}, ...}`), confirmé sur de vrais
// exports v1. `json[0]`/`json[count]` fonctionnent identiquement sur un
// vrai tableau ou sur cet objet (l'accès par indice numérique d'un objet
// JS résout implicitement en clé chaîne), ce qui explique que
// Qcm.import() ne fasse jamais `Array.isArray` et se contente d'une
// boucle `while (json[count] !== undefined)`. Chaque question porte sa
// liste de réponses embarquée dans le HTML de `question` (un
// <ol><li>...</li></ol>, potentiellement absent si `reponse` ne l'est
// pas non plus) et les bonnes réponses sont indiquées séparément par une
// liste de lettres A-D dans `reponse` (champ souvent absent en pratique
// - aucune réponse marquée correcte dans ce cas, Question.importQcmV1 ne
// l'exige pas).
export interface RawQcmV1Question { question: string, reponse?: string }

// markdown/aiken : compileMarkdownQcm()/parseAikenQcm() (markdownQcm.ts/aikenQcm.ts)
// partagent la même forme ParsedQcm — son `questions: ParsedQuestion[]` a déjà
// exactement la forme PreviewQuestion[] attendue par renderQuestionsPreview()
// (content/displayMode/answers), donc LibraryPreview.svelte peut le passer tel quel,
// sans conversion dédiée comme parseQcmV1ToPreview() pour le format v1.
export type QcmPreviewData =
  | { format: 'qcmcam2', name: string, raw: RawQcmExport }
  | { format: 'qcmcam1', name: string, raw: RawQcmV1Question[] }
  | { format: 'markdown', name: string, raw: ParsedQcm }
  | { format: 'aiken', name: string, raw: ParsedQcm }

export function looksLikeQcmFile (name: string): boolean {
  return /\.(txt|json|md)$/i.test(name)
}

function isRawAnswer (value: unknown): value is RawAnswer {
  return value !== null && typeof value === 'object' &&
    typeof (value as RawAnswer)._content === 'string' &&
    typeof (value as RawAnswer)._isCorrect === 'boolean'
}

function isRawQuestion (value: unknown): value is RawQuestion {
  return value !== null && typeof value === 'object' &&
    typeof (value as RawQuestion)._content === 'string' &&
    typeof (value as RawQuestion)._displayMode === 'string' &&
    Array.isArray((value as RawQuestion)._answers) &&
    (value as RawQuestion)._answers.every(isRawAnswer)
}

function isRawQcmV1Question (value: unknown): value is RawQcmV1Question {
  return value !== null && typeof value === 'object' && typeof (value as RawQcmV1Question).question === 'string'
}

// Reconstruit la liste ordonnée de questions v1 en parcourant les clés
// numériques successives à partir de 0 — cf le commentaire de
// RawQcmV1Question ci-dessus, `parsed` est un objet `{"0": ..., "1": ...}`,
// pas un tableau. N'exige que le premier élément (l'entrée "0") pour
// reconnaître le format ; les entrées suivantes qui ne ressembleraient
// pas à une question valide sont simplement ignorées (`count` avance
// quand même), exactement comme le fait déjà Qcm.import() en pratique :
// Question.importQcmV1() retourne `undefined` pour une entrée sans
// `question`, et l'appelant se contente de ne pas l'ajouter au qcm.
function extractV1Questions (parsed: unknown): RawQcmV1Question[] | null {
  if (parsed === null || typeof parsed !== 'object') return null
  const indexed = parsed as Record<number, unknown>
  if (!isRawQcmV1Question(indexed[0])) return null
  const questions: RawQcmV1Question[] = []
  let count = 0
  while (indexed[count] !== undefined) {
    if (isRawQcmV1Question(indexed[count])) questions.push(indexed[count] as RawQcmV1Question)
    count++
  }
  return questions
}

function nameFromFilename (filename: string | undefined): string {
  if (filename === undefined || filename === '') return t('library.defaultImportedName')
  return filename.includes('.') ? filename.split('.').slice(0, -1).join('.') : filename
}

// Valide qu'un contenu récupéré est bien un QCM importable, sans rien
// persister — utilisé pour la prévisualisation avant import (voir
// LibraryPreview.svelte). Reconnaît les quatre formats que Qcm.import()
// accepte : l'export qcmcam2 courant (discriminant `type`), l'ancien
// format v1 de QCMCam (objet à clés numériques successives, voir
// extractV1Questions ci-dessus — filename sert alors de titre, comme
// Qcm.import() le fait déjà pour ce format), le Markdown QCMCam et
// l'Aiken (tous deux détectés/compilés par les mêmes fonctions que
// Qcm.import(), cf markdownQcm.ts/aikenQcm.ts — un seul point de vérité
// pour la détection de format entre l'import classique et cette
// prévisualisation). Va plus loin que Qcm.import() sur la forme du
// format qcmcam2 : un fichier tiers peut annoncer `type: "qcmcam2"` tout
// en ayant un `questions`/`_answers` absent ou malformé (fichier tronqué,
// généré à la main, etc.) — sans cette vérification structurelle,
// LibraryPreview.svelte plantait dans son .map() sur un champ manquant,
// capturé par un catch générique qui affichait alors le mauvais message
// ("proxy injoignable" plutôt que "fichier non compatible", pourtant
// explicitement prévu par la spec).
export function validateQcmContent (text: string, filename?: string): QcmPreviewData {
  // Un échec de JSON.parse ne doit pas empêcher de tenter les formats texte
  // (Markdown, Aiken) juste en dessous — même logique que Qcm.import().
  let parsed: any
  try {
    parsed = JSON.parse(text)
  } catch (e) {
    parsed = undefined
  }
  if (parsed !== undefined) {
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.type === 'qcmcam2') {
      if (typeof parsed.qcm !== 'object' || parsed.qcm === null) {
        throw new LibraryError('invalid-format', t('library.error.incompatibleFile'))
      }
      if (!Array.isArray(parsed.questions) || !parsed.questions.every(isRawQuestion)) {
        throw new LibraryError('invalid-format', t('library.error.incompatibleFile'))
      }
      const name = typeof parsed.qcm._name === 'string' && parsed.qcm._name !== '' ? parsed.qcm._name : t('library.defaultImportedName')
      return { format: 'qcmcam2', name, raw: parsed as RawQcmExport }
    }
    const v1Questions = extractV1Questions(parsed)
    if (v1Questions !== null) {
      return { format: 'qcmcam1', name: nameFromFilename(filename), raw: v1Questions }
    }
  }
  if (looksLikeMarkdownQcm(text)) {
    const raw = compileMarkdownQcm(text)
    const name = raw.name !== undefined && raw.name !== '' ? raw.name : nameFromFilename(filename)
    return { format: 'markdown', name, raw }
  }
  if (looksLikeAiken(text)) {
    return { format: 'aiken', name: nameFromFilename(filename), raw: parseAikenQcm(text) }
  }
  throw new LibraryError('invalid-format', t('library.error.incompatibleFile'))
}
