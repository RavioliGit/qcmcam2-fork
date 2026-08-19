import { describe, it, expect } from 'vitest'
import { parseShareUrl, normalizeDavPath, refusDuProxy } from './webdav'
import { LibraryError } from './types'

describe('parseShareUrl', () => {
  it('extrait instance et jeton d’un lien de partage', () => {
    expect(parseShareUrl('https://nuage.apps.education.fr/s/AbCd1234'))
      .toEqual({ instance: 'nuage.apps.education.fr', token: 'AbCd1234' })
  })

  it('accepte un lien avec chemin supplémentaire après le jeton', () => {
    expect(parseShareUrl('https://cloud.exemple.fr/s/XyZ/download?path=/a'))
      .toEqual({ instance: 'cloud.exemple.fr', token: 'XyZ' })
  })

  it('renvoie null sur une URL sans jeton de partage', () => {
    expect(parseShareUrl('https://cloud.exemple.fr/remote.php/dav/files/sebc/')).toBeNull()
  })

  it('renvoie null sur une chaîne qui n’est pas une URL', () => {
    expect(parseShareUrl('nuage.apps.education.fr')).toBeNull()
  })
})

describe('normalizeDavPath', () => {
  it('retire les barres obliques de début et de fin', () => {
    expect(normalizeDavPath('/Dossier/QCM/')).toBe('Dossier/QCM')
  })

  it('réduit les barres obliques répétées', () => {
    expect(normalizeDavPath('a//b')).toBe('a/b')
  })

  it('accepte un chemin vide', () => {
    expect(normalizeDavPath('')).toBe('')
  })

  it('refuse tout segment de remontée', () => {
    expect(() => normalizeDavPath('a/../../etc/passwd')).toThrow(LibraryError)
  })

  it('refuse une remontée en tout début de chemin', () => {
    expect(() => normalizeDavPath('../secrets')).toThrow(LibraryError)
  })
})

// Séparation chemin sortant / chemin entrant (voir commentaires de
// normalizeDavPath et normalizePath dans webdav.ts) : normalizeDavPath ne
// s'applique qu'au chemin SORTANT (celui que fetchFromProxy envoie au
// proxy) ; parsePropfindXml/extractPathAfterWebdavRoot, qui lisent les
// hrefs renvoyés par le serveur (chemin ENTRANT), passent par
// normalizePath — une fonction interne non exportée, au comportement
// permissif (aucune validation, jamais d'exception), pour qu'un href
// serveur inattendu ne puisse jamais faire échouer tout le listing d'un
// dossier. Cette voie entrante n'est pas testée ici : parsePropfindXml
// dépend de DOMParser, absent de l'environnement 'node' de ces tests
// (voir vitest.config.ts) — et normalizePath n'est délibérément pas
// exportée seulement pour les besoins d'un test (ça alourdirait l'API
// publique du module). Le test ci-dessous verrouille seulement l'autre
// moitié de la séparation : normalizeDavPath ne touche pas à un chemin
// sortant qui ne comporte aucune remontée, au-delà du nettoyage des
// barres obliques déjà couvert plus haut.
describe('normalizeDavPath (chemin sortant uniquement, cf. normalizePath pour le chemin entrant)', () => {
  it('laisse intact un chemin sortant sans segment de remontée', () => {
    expect(normalizeDavPath('Dossier/Sous-dossier/fichier.json')).toBe('Dossier/Sous-dossier/fichier.json')
  })
})

// refusDuProxy n'est exportée que pour ce test (logique pure, cf. son
// commentaire dans webdav.ts) : elle doit rester robuste à un corps qui
// n'est pas du JSON (proxy injoignable, page d'erreur HTML de l'hébergeur,
// réponse tronquée) sans jamais faire lever d'exception d'analyse.
describe('refusDuProxy', () => {
  it('lit le code d’un refus du proxy (instance-not-allowed)', () => {
    expect(refusDuProxy('{"source":"proxy","code":"instance-not-allowed","error":"…"}'))
      .toBe('instance-not-allowed')
  })

  it('lit un autre code de refus du proxy (invalid_token)', () => {
    expect(refusDuProxy('{"source":"proxy","code":"invalid_token","error":"…"}'))
      .toBe('invalid_token')
  })

  it('renvoie null pour un JSON valide sans marqueur "source":"proxy"', () => {
    expect(refusDuProxy('{"error":"Interdit"}')).toBeNull()
  })

  it('renvoie null pour un corps qui n’est pas du JSON', () => {
    expect(refusDuProxy('<html><body>403 Forbidden</body></html>')).toBeNull()
  })

  it('renvoie null pour un corps vide', () => {
    expect(refusDuProxy('')).toBeNull()
  })
})
