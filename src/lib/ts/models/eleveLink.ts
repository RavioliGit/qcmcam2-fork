// Lien élève : URL vers eleve.html ciblant UN QCM précis d'un partage
// Nextcloud public en lecture seule (voir CLAUDE.md, section lecteur
// autonome). Point de vérité unique, utilisé à la fois par le générateur
// côté enseignant (LibraryPreview.svelte) et par le lecteur (EleveApp.svelte).
//
// Volontairement PAS de champ password : le lien est diffusé à toute une
// classe (historique navigateur, logs de proxy compris), y embarquer un
// secret de partage protégé le viderait de son sens. Un lien élève ne peut
// donc viser qu'un partage public sans mot de passe.
export interface EleveLink {
  instance: string
  token: string
  path: string
  name: string
}

export function buildEleveLinkUrl (base: string, link: EleveLink): string {
  const params = new URLSearchParams({
    instance: link.instance,
    token: link.token,
    path: link.path,
    name: link.name
  })
  return base + '?' + params.toString()
}

export function parseEleveLinkFromUrl (url: string): EleveLink | null {
  const params = new URL(url).searchParams
  const instance = params.get('instance')
  const token = params.get('token')
  const path = params.get('path')
  const name = params.get('name') ?? ''
  if (instance === null || instance === '' || token === null || token === '' || path === null || path === '') return null
  return { instance, token, path, name }
}

// Clé stable identifiant un QCM pour l'historique local (eleveStorage.ts) —
// pas de hash de contenu : le contenu peut changer légitimement (correction
// d'une coquille) sans que ce soit "un autre QCM" du point de vue de l'élève.
export function eleveLinkKey (link: Pick<EleveLink, 'instance' | 'token' | 'path'>): string {
  return link.instance + '::' + link.token + '::' + link.path
}
