# Spare Parts Finder

Application hors ligne. Les données (`d/`) sont chiffrées ; un code est nécessaire pour les lire.

## Donner un accès

Ouvrez `partage.html` (adresse de l'application suivie de `partage.html`) et entrez votre code principal.
« Créer un code » donne un code à usage unique : il marche sur le premier appareil qui le saisit, puis il est refusé ailleurs.
« Retirer » coupe l'accès : l'appareil efface ses données à sa prochaine connexion.

Le dossier `service/` est le service Cloudflare qui note les codes utilisés. Il ne contient ni code, ni donnée, ni clé.
Le code principal ouvre toujours l'application : gardez-le pour vous.
