#!/usr/bin/env bash
#
# Génère public/images/og-image.png (1200x630), la vignette servie aux scrapers
# Open Graph / Twitter (cf. les balises <meta property="og:*"> de index.html).
#
# Le rendu vient de scripts/og-image.html, mis en page par Chromium headless :
# c'est ce fichier HTML qu'il faut modifier pour changer le visuel ou le texte.
#
# Usage :
#   ./scripts/build-og-image.sh [fichier-de-sortie]
#
# Dépendances : chromium (ou chrome) + ImageMagick.
# Après régénération, penser à vérifier que og:image:width / og:image:height
# dans index.html correspondent toujours, et à forcer un nouveau scrape côté
# réseaux sociaux (leur cache est agressif).

set -euo pipefail

readonly WIDTH=1200
readonly HEIGHT=630

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
template="$repo_root/scripts/og-image.html"
output="${1:-$repo_root/public/images/og-image.png}"

# --- Dépendances ------------------------------------------------------------

chromium=""
for candidate in chromium-browser chromium google-chrome google-chrome-stable; do
  if command -v "$candidate" >/dev/null 2>&1; then
    chromium="$candidate"
    break
  fi
done
if [[ -z "$chromium" ]]; then
  echo "Erreur : aucun Chromium trouvé (chromium-browser, chromium, google-chrome)." >&2
  exit 1
fi

magick=""
for candidate in magick convert; do
  if command -v "$candidate" >/dev/null 2>&1; then
    magick="$candidate"
    break
  fi
done
if [[ -z "$magick" ]]; then
  echo "Erreur : ImageMagick introuvable (magick ou convert)." >&2
  exit 1
fi

if [[ ! -f "$template" ]]; then
  echo "Erreur : gabarit manquant : $template" >&2
  exit 1
fi

# Le gabarit n'utilise aucune webfont : si les polices ne sont pas installées,
# Chromium retombe silencieusement sur un substitut et la mise en page bouge.
if command -v fc-list >/dev/null 2>&1; then
  # La liste est capturée d'un coup : avec « pipefail », un grep -q qui sort tôt
  # ferme le tuyau et fait échouer fc-list (SIGPIPE), d'où un faux négatif.
  installed_fonts="$(fc-list : family || true)"
  for font in Montserrat "Open Sans"; do
    if ! grep -qi "$font" <<<"$installed_fonts"; then
      echo "Attention : police « $font » absente, le rendu utilisera un substitut." >&2
    fi
  done
fi

# --- Rendu ------------------------------------------------------------------

tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"' EXIT
raw="$tmp_dir/og-raw.png"

# --headless : capture directe sans serveur X.
# --force-device-scale-factor=1 : sinon un bureau HiDPI double les dimensions.
# --hide-scrollbars : évite une barre grise sur le bord droit.
"$chromium" \
  --headless \
  --disable-gpu \
  --no-sandbox \
  --hide-scrollbars \
  --force-device-scale-factor=1 \
  --window-size="$WIDTH,$HEIGHT" \
  --screenshot="$raw" \
  "$template" >/dev/null 2>&1

if [[ ! -s "$raw" ]]; then
  echo "Erreur : Chromium n'a produit aucune capture." >&2
  exit 1
fi

dimensions="$("$magick" identify -format '%wx%h' "$raw")"
if [[ "$dimensions" != "${WIDTH}x${HEIGHT}" ]]; then
  echo "Erreur : capture en $dimensions au lieu de ${WIDTH}x${HEIGHT}." >&2
  exit 1
fi

# -strip : retire les métadonnées (quelques Ko de gagnés, rien d'utile dedans).
"$magick" "$raw" -strip -define png:compression-level=9 "$output"

echo "Écrit : $output ($dimensions, $(du -h "$output" | cut -f1))"
