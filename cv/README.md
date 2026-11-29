# Le CV

`cv-source.html` est la source du CV. Le PDF à la racine du dossier
(`CV-Jaurys-Maigret.pdf`) en est le rendu : A4, une page.

## La DA

Une page de magazine plutôt qu'un gabarit : papier crème, encre noire, un seul
rouge. Le nom et les titres en Instrument Serif (italique pour « Maigret » et
les intitulés), les faits en IBM Plex Sans. Une colonne étroite à gauche pour
ce qu'on cherche vite (photo, contact, savoir-faire, outils, langues, QR code
du portfolio), une colonne large pour le parcours. Dans le code, la colonne
principale vient en premier : les ATS la lisent avant la colonne latérale.

## Pourquoi il passe les ATS

Un ATS (logiciel de tri des candidatures) lit le texte du PDF dans l'ordre
où il le trouve. Ce CV est construit pour ça :

- **ordre de lecture maîtrisé** : la colonne principale est la première dans
  le code, la colonne latérale ensuite. Vérifié avec `pdftotext -raw` (ordre
  du fichier) ; un lecteur qui reconstruit la mise en page peut, lui, mêler
  un peu les deux colonnes ;
- **intitulés standards** : Profil, Expérience professionnelle, Formation,
  Compétences ;
- **tout est du vrai texte**, y compris le téléphone, l'e-mail et les liens,
  rien n'est dans une image ;
- **polices intégrées en TrueType**. L'ancien PDF en contenait en Type 3,
  un format que certains ATS lisent mal, parfois en charabia ;
- **tailles lisibles** : 9,3 pt minimum pour le texte courant (l'ancien
  descendait à 5,4 pt sur certains libellés).

Vérifié avec `pdftotext -raw` : le texte ressort dans l'ordre du fichier.

## Modifier le CV

Tout le contenu est en clair dans `cv-source.html`. **Le CV tient sur une
page** : si tu ajoutes une ligne, il faut en retirer une ailleurs.

## Regénérer le PDF

Ouvre `cv-source.html` dans Chrome → Imprimer → « Enregistrer au format
PDF », format A4, marges « Aucune », et coche **Graphismes d'arrière-plan**
(sinon le bandeau noir sort en blanc). Le QR code est dans
`qr-portfolio.svg` : le remplacer dans la page à l'endroit `<!--QR-->`.

Les polices sont dans `cv/fonts/` : garde-les à côté du fichier.

## Le QR code

Il pointe vers https://jaurysmgrt.github.io/Portfolio et a été vérifié
lisible à 300 et 600 dpi.
