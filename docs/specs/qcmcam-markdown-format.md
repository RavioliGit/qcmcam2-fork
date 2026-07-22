# Format "QCMCam-Markdown" — spécification pour génération de contenu

Ce document décrit le format texte accepté par QCMCam 2 pour rédiger un
questionnaire à choix multiples (QCM). Il est destiné à être fourni à une IA
générative comme référence exacte du format à produire : toute sortie doit
respecter strictement la syntaxe et les contraintes ci-dessous pour être
importée sans erreur dans l'application.

Ce format est accepté à l'import (fichier `.md`, URL, texte collé, ou fichier
d'une bibliothèque Nextcloud) et correspond exactement à ce que produit
l'éditeur Markdown intégré de l'application — un document généré selon cette
spec peut être collé tel quel dans QCMCam 2.

## Principe général

**Un document = un QCM.** Le document est composé d'un titre optionnel suivi
d'une ou plusieurs questions. Chaque question comprend un énoncé et jusqu'à 4
réponses, dont une ou plusieurs sont marquées correctes. Un bloc `##` peut
aussi être une simple diapositive d'information, sans aucune réponse ni
notation (voir ci-dessous).

## Structure d'ensemble

```
# Titre du QCM {colored}

## Énoncé de la première question {timer=30 zoom=1.2 shuffle=false disposition=classic}

- [ ] Réponse fausse
- [x] Réponse correcte
- [ ] Réponse fausse

## Énoncé de la deuxième question

- [x] Première réponse correcte
- [x] Deuxième réponse correcte
- [ ] Réponse fausse
- [ ] Réponse fausse
```

## Règles de syntaxe

### Titre du QCM (optionnel)

- Une ligne `# Titre du QCM`, uniquement si elle est la toute première ligne
  non vide du document (avant la première ligne `##`). Absente ou placée
  ailleurs, elle est ignorée et le nom du QCM sera celui donné au moment de
  l'import.
- Suffixe optionnel `{colored}` sur cette même ligne : active la coloration
  des réponses (une couleur par position A/B/C/D) pour l'ensemble du QCM.
  Omettre ce suffixe pour un QCM sans coloration particulière (cas le plus
  courant).

### Question

- Une ligne `## Énoncé de la question` démarre une nouvelle question. Tout ce
  qui suit cette ligne, jusqu'à la première ligne de réponse (`- [ ]` ou
  `- [x]`), fait partie de l'énoncé — formatage Markdown standard autorisé
  (gras `**...**`, italique `*...*`, liens `[texte](url)`), sur une ou
  plusieurs lignes.
- Suffixe de métadonnées optionnel en fin de ligne `##`, forme
  `{clé=valeur clé2=valeur2 flag}` (séparateurs : espace ou virgule) :

  | Clé | Effet | Valeur par défaut si absente |
  |---|---|---|
  | `timer=N` | Minutage de la question, en secondes (nombre entier). | pas de minutage |
  | `shuffle=false` | Désactive le mélange de l'ordre des réponses à l'affichage. Toute autre valeur (ou absence) = mélange activé. | `true` (mélange activé) |
  | `zoom=N` | Taille du texte de la question, en facteur multiplicatif (`1` = normal, `1.2` = 20% plus grand, `0.8` = 20% plus petit). | `1` |
  | `disposition=...` | Mise en page. Valeurs possibles : `classic` (texte simple, défaut), `imageAbove`, `imageAside`, `imagesInAnswers`, `answerWithoutContent`. **Laisser `classic` (ou omettre) pour insérer une image** (voir section dédiée ci-dessous) — les autres valeurs pilotent une mise en page pensée pour l'éditeur classique et n'ont pas d'effet de positionnement particulier sur une image insérée via la syntaxe Markdown. `answerWithoutContent` reste utile hors contexte image (réponses réduites à de simples pastilles colorées). | `classic` |

  Ces clés se combinent librement sur une seule ligne, ex. :
  `## Une question chronométrée {timer=20 zoom=1.1}`.

### Diapositive d'information (sans réponse)

- **Aucun flag particulier** : un bloc `## énoncé` qui n'est suivi
  d'**aucune** ligne de réponse (`- [ ]`/`- [x]`) avant le `##` suivant (ou
  la fin du document) est de fait une diapositive d'information pure,
  affichée mais **non notée** — l'absence de réponses suffit à le
  signaler. Contrairement à une question normale, ce bloc n'est pas soumis
  aux règles « entre 2 et 4 réponses » / « au moins une réponse `[x]` » de
  la section Réponses, et ne compte pas dans le nombre de questions notées
  du QCM.
- Le texte qui suit la ligne `##` (jusqu'au `##` suivant) est l'énoncé
  affiché sur cette diapositive, avec le même formatage Markdown qu'un
  énoncé de question normale (gras, italique, liens, images, LaTeX), sur
  une ou plusieurs lignes (y compris des lignes vides).
- Exemple :

  ```
  ## Ce QCM provient de https://exemple.fr/qcm/42.

  Utilisé avec l'aimable autorisation de l'auteur du site.
  ```

### Réponses

- Une ligne `- [ ] texte de la réponse` (fausse) ou `- [x] texte de la
  réponse` (correcte, `x` insensible à la casse) par réponse.
- **4 réponses maximum par question.** Ne jamais en générer davantage — une
  5ᵉ réponse et au-delà serait ignorée à l'import.
- **Au moins une réponse doit être cochée `[x]`.** Une question sans aucune
  réponse correcte est importée quand même mais signalée comme invalide —
  à éviter systématiquement dans le contenu généré.
- Le nombre de réponses cochées détermine automatiquement le mode de la
  question, **il n'y a rien d'autre à préciser** :
  - exactement une réponse `[x]` → question à réponse unique ;
  - deux réponses `[x]` ou plus → question à réponses multiples, appliqué
    automatiquement.
- Le texte de chaque réponse peut contenir du formatage Markdown en ligne et
  des formules mathématiques, mais reste sur une seule ligne (pas de retour à
  la ligne à l'intérieur d'une réponse).
- Une fois la liste des réponses commencée, toute ligne qui n'est plus une
  ligne de réponse (`- [ ]`/`- [x]`) est ignorée — ne rien écrire entre les
  réponses d'une même question à part d'autres réponses.

### Formules mathématiques (LaTeX)

- `$...$` pour une formule en ligne, `$$...$$` pour une formule isolée
  (bloc). Utilisable aussi bien dans l'énoncé que dans le texte d'une
  réponse.
- Exemple : `Calculer $\int_0^1 x^2\,dx$` ou une réponse
  `- [x] $\frac{1}{3}$`.
- **Ne jamais utiliser les balises HTML `<sup>`/`<sub>`** : l'éditeur
  Markdown cible ne les interprète pas. Tout exposant ou indice (unité,
  puissance, formule chimique...) doit passer par la notation LaTeX
  ci-dessus à la place. Exemples : `$g.L^{-1}$`, `$10^3$`.
- **Ne pas ignorer/supprimer une balise `<sup>`/`<sub>` du contenu
  source** : sa seule présence est le signal qu'une formule LaTeX est
  nécessaire à cet endroit précis. La retirer sans la convertir produit un
  texte trompeur qui a l'air correct mais ne l'est pas — ex. un texte
  source `60 km.h<sup>-1</sup>` dont on se contente de retirer les balises
  donne `60 km.h-1` (le `-1` semble être soustrait au lieu d'être un
  exposant). Convertir systématiquement `<sup>X</sup>` en `^{X}` et
  `<sub>X</sub>` en `_{X}` à l'intérieur d'un `$...$`, jamais l'inverse.
  Exemples : `km.h<sup>-1</sup>` → `$km.h^{-1}$` ;
  `10<sup>3</sup>` → `$10^{3}$` ; `H<sub>2</sub>O` → `$H_2O$`.

### Formules chimiques

- Si une formule chimique est reconnaissable dans le contenu source —
  molécule (H2O, CO2...), ion (Ca2+, Cl-...), équation de réaction... —
  la retranscrire en notation LaTeX plutôt qu'en texte brut, avec la même
  syntaxe `$...$`/`$$...$$` que pour toute formule mathématique.
- Exemples : `$H_2O$`, `$CO_2$`, `$Ca^{2+}$`, `$Cl^-$`,
  `$C_3H_8 + 5\,O_2 \rightarrow 3\,CO_2 + 4\,H_2O$`.

### Images

- Syntaxe Markdown standard `![texte alternatif](source)`, utilisable dans
  l'énoncé d'une question **et** dans le texte d'une réponse. Deux formes de
  `source` sont acceptées et fonctionnent de façon identique :
  - une URL classique : `![un chat](https://exemple.fr/chat.png)` ;
  - une image encodée en base64 (URI `data:`) :
    `![logo](data:image/png;base64,iVBORw0KG...)`.
- Fonctionne avec la mise en page par défaut (`classic`, cf tableau
  ci-dessus) — l'image s'affiche en ligne à l'endroit où elle est écrite dans
  le texte. **Ne pas combiner avec `disposition=imageAbove` /
  `imageAside` / `imagesInAnswers`** : ces valeurs pilotent une mise en page
  pensée pour l'éditeur classique et n'apportent pas de positionnement
  particulier à une image insérée par cette syntaxe.
- Aucune assistance d'upload/glisser-déposer dans l'éditeur Markdown : la
  source de l'image (URL ou base64) doit être fournie telle quelle dans le
  texte.

### Séparation entre questions

- Une ligne vide entre le bloc de réponses d'une question et le `##` suivant
  est recommandée pour la lisibilité mais n'est pas obligatoire pour
  l'analyse du document.

## Exemple complet

```markdown
# Géographie et mathématiques de base

## Quelle est la capitale de la France ?

- [ ] Lyon
- [x] Paris
- [ ] Marseille
- [ ] Toulouse

## Parmi ces nombres, lesquels sont premiers ?

- [x] 2
- [ ] 4
- [x] 7
- [ ] 9

## Calculer $\int_0^1 x^2\,dx$ {timer=30}

- [ ] $\frac{1}{2}$
- [x] $\frac{1}{3}$
- [ ] $1$
```

Ce document produit un QCM de 3 questions : une à réponse unique sans
minutage, une à réponses multiples (deux bonnes réponses cochées), et une à
réponse unique chronométrée à 30 secondes.

## Contraintes à respecter impérativement pour une génération valide

1. Toujours commencer chaque question par une ligne `## ...` — jamais de
   texte de question sans ce préfixe.
2. Entre 2 et 4 réponses par question (jamais 1 seule, jamais plus de 4) —
   sauf diapositive d'information, qui n'a **aucune** réponse.
3. Toujours au moins une réponse `[x]` — sauf diapositive d'information.
4. Si une image est utilisée, syntaxe `![alt](source)` uniquement (URL ou
   base64), sans `disposition` autre que `classic` (voir section Images).
5. Une réponse = une seule ligne (pas de saut de ligne interne).
6. Le suffixe `{...}` de métadonnées est optionnel partout ; ne l'ajouter que
   si une valeur différente du défaut est réellement voulue (minutage,
   réponses non mélangées, zoom, coloration).
7. Jamais de balises `<sup>`/`<sub>` : tout exposant/indice (y compris une
   formule chimique reconnaissable) se retranscrit en LaTeX (`$...$`).
