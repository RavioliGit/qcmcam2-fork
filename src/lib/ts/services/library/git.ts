import type { LibrarySource } from './types'

// GitHub : /owner/repo[/tree/<ref>/<chemin>]
// GitLab : /groupe[/sous-groupe…]/projet/-/tree/<ref>[/<chemin>] — le segment
// « /-/ » est le seul marqueur fiable, un hôte GitLab pouvant être n'importe
// quelle forge auto-hébergée (dont forge.apps.education.fr).
export function parseGitUrl (url: string): LibrarySource | null {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch (e) {
    return null
  }
  const chemin = parsed.pathname.replace(/^\/+/, '').replace(/\/+$/, '')
  if (chemin === '') return null

  if (parsed.hostname === 'github.com' || parsed.hostname === 'www.github.com') {
    const segments = chemin.split('/')
    if (segments.length < 2) return null
    const repo = segments.slice(0, 2).join('/')
    if (segments[2] !== 'tree') return { provider: 'github' as const, host: 'github.com', repo, ref: '', basePath: '' }
    return {
      provider: 'github' as const,
      host: 'github.com',
      repo,
      ref: segments[3] ?? '',
      basePath: segments.slice(4).join('/')
    }
  }

  const separateur = chemin.indexOf('/-/tree/')
  if (separateur === -1) return null
  const repo = chemin.slice(0, separateur)
  const reste = chemin.slice(separateur + '/-/tree/'.length).split('/')
  if (repo === '' || reste[0] === undefined || reste[0] === '') return null
  return {
    provider: 'gitlab' as const,
    host: parsed.hostname,
    repo,
    ref: reste[0],
    basePath: reste.slice(1).join('/')
  }
}

// L'API GitHub renvoie le contenu des fichiers en base64. atob() produit une
// chaîne d'unités de code latin-1 : la relire telle quelle détruit tout
// caractère non ASCII, et les QCM sont en français. Il faut donc repasser par
// les octets avant de décoder en UTF-8.
export function decodeBase64Utf8 (b64: string): string {
  const binaire = atob(b64.replace(/\s/g, ''))
  const octets = Uint8Array.from(binaire, (c) => c.charCodeAt(0))
  return new TextDecoder('utf-8').decode(octets)
}
