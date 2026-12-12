# Lancer le site en local

Depuis la racine du dépôt, exécuter `LISTEN_ADDR=127.0.0.1:3000 cargo run --locked`.
La version française est sur [localhost:3000/fr](http://localhost:3000/fr) et la version anglaise sur [localhost:3000](http://localhost:3000/).
Relancer Cargo après avoir modifié les templates, les styles ou le JavaScript intégrés au binaire.

Le conteneur conserve son écoute par défaut sur `0.0.0.0:3000`.
Laisser `POSTHOG_KEY` vide pour désactiver la mesure d’audience.

Le formulaire prépare un e-mail dans la messagerie du visiteur. Il peut inclure une proposition de créneau avec le fuseau local. Pour proposer directement la réservation, définir `CALENDLY_URL` avec le lien HTTPS public du rendez-vous de 20 minutes sur calendly.com, sans paramètres, puis relancer le serveur. Le calendrier s’ouvre uniquement lorsque le visiteur suit le lien.
