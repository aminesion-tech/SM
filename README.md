# SM

Application hors ligne. Les données (`d/`) sont chiffrées ; un code est nécessaire pour les lire.

## Partager l'application avec quelqu'un

Ouvrez `partage.html` (même adresse que l'application, suivie de `partage.html`) et entrez votre code principal.
Pour chaque personne, « Créer un code » donne un code personnel de 24 caractères et le lien à lui envoyer.
Téléchargez ensuite `acces.json` et déposez-le dans le dépôt (Add file → Upload files → Commit changes).

- Retirer une personne : bouton « Retirer », puis publier `acces.json` de nouveau. Son code ne marche plus,
  et ses appareils effacent les données à leur prochaine connexion.
- Limite : ce qui a déjà été copié ne peut pas être repris, et l'historique du dépôt garde les anciennes versions
  de `acces.json`. Pour couper vraiment un accès, republiez les données avec un nouveau code principal,
  puis recréez les codes des personnes qui gardent l'accès.
- Le code principal ouvre toujours l'application : gardez-le pour vous.

Tests : `node --test tests/*.test.js` (Node 20 ou plus, rien à installer).
