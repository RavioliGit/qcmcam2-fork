# Captures d'écran du guide, automatisées

`docs/` n'est pas déployé (≠ `public/docs/`) : ce dossier est de l'outillage de travail.

## Guide « Anonyme » (images 26 à 30)

```sh
npm start                                    # serveur Vite sur http://localhost:5173
python3 docs/captures/captures-anonyme.py    # écrit les 5 PNG dans les 5 guides
```

Le script écrit directement dans `public/docs/guide/images/` et copie à l'identique dans
`guide-en/`, `guide-de/`, `guide-es/`, `guide-it/` — l'interface capturée est en français dans les
cinq guides (même convention que `docs/captures-guide-eleve.md`).

Images produites :

| Fichier | Contenu |
| --- | --- |
| `26-anonyme-vue-ensemble.png` | poste, scan en cours, statistiques affichées |
| `27-anonyme-mode-anonyme.png` | poste, option « Vote anonyme » cochée |
| `28-anonyme-qrcode.png` | poste, QR code et code d'appairage du téléphone |
| `29-anonyme-scan-accueil.png` | téléphone, écran d'accueil (lien cartes, astuce écran d'accueil) |
| `30-anonyme-scan-autonome.png` | téléphone, mode autonome, cartes manquantes numérotées |

### Prérequis

* `playwright` pour Python **et son Chromium** :
  `pip install playwright && playwright install chromium` ;
* `ffmpeg` (paquet système).

Attention à la version de Python : `playwright` doit être installé pour celle qu'invoque la
commande (`python3.12 …` si le paquet vit dans `~/.local/lib/python3.12`).

### Comment la caméra est simulée

Aucune webcam réelle : Chromium est lancé avec

```
--use-fake-device-for-media-stream --use-fake-ui-for-media-stream
--use-file-for-fake-video-capture=<fichier.y4m>
```

Le y4m est fabriqué à la volée par `ffmpeg` depuis `planche-marqueurs.png`, une planche de
30 cartes ArUco orientées pour donner la répartition A:9 B:6 C:7 D:8 (la légende est imprimée sur
la planche). Chromium n'accepte que du y4m brut, d'où le format imposé : 1920×1080, 10 im/s,
`yuv420p`. Trois secondes suffisent — l'image est fixe.

Le résultat est reproductible au pixel près, et les captures ne dépendent ni de l'éclairage ni du
matériel. Pour changer la répartition des réponses, il faut refaire la planche (les cartes sont
pivotées : la rotation d'un marqueur ArUco EST la réponse, cf. `services/markerdetection.ts`).

### Détails qui comptent dans le script

* le nom de la caméra est réécrit en « Webcam HD » : il vaut sinon le chemin du fichier y4m ;
* le vote anonyme exige un **nouveau** scan avant la capture, les numéros n'étant effacés de
  l'image qu'à la frame suivante ;
* la page téléphone est ouverte avec un **UA Android**, sinon l'astuce « écran d'accueil » affiche
  son libellé générique au lieu du chemin Android ;
* la capture du mode autonome règle **34 participants** pour 30 cartes filmées : il en manque 4,
  donc moins de six, donc le bandeau liste leurs numéros ; et elle passe une question pour faire
  apparaître le bouton « question précédente ».
