use super::{render, Router, Template, ASSET_VERSION, SITE_URL};
use axum::{response::Redirect, routing::get};

pub struct Page {
    pub path: &'static str,
    title: &'static str,
    summary: &'static str,
    sections: &'static [(&'static str, &'static str)],
    related: (&'static str, &'static str),
}

#[derive(Template)]
#[template(path = "detail.html")]
struct DetailTemplate {
    styles: &'static str,
    is_french: bool,
    page: &'static Page,
    en: &'static str,
    fr: &'static str,
}

pub fn routes() -> Router<Option<&'static str>> {
    let mut router = Router::new();
    for [en, fr] in PAGES {
        for page in [en, fr] {
            router = router
                .route(
                    page.path,
                    get(move || async move {
                        render(DetailTemplate {
                            styles: include_str!("../static/styles.css"),
                            is_french: page.path == fr.path,
                            page,
                            en: en.path,
                            fr: fr.path,
                        })
                    }),
                )
                .route(
                    &format!("{}/", page.path),
                    get(move || async move { Redirect::permanent(page.path) }),
                );
        }
    }
    router
}

// Each pair shares one route registration and one reciprocal set of language links.
pub static PAGES: &[[Page; 2]] = &[
    [
        Page {
            path: "/work/peaksys",
            title: "Peaksys · Updating 1,700+ repositories",
            summary: "At Cdiscount’s technology subsidiary, I work on developer tooling, from the Backstage portal to Shepherd, which manages updates across more than 1,700 repositories.",
            sections: &[
                ("One change, many codebases",
                "A shared convention changes. How do you identify the services it affects, apply the change and let each team review it? Repeating the same edit by hand makes it hard to see what is left."),
                ("Where Shepherd fits",
                "Shepherd centralizes repository management and updates. My work at Peaksys also covers Backstage plugins, a service catalog and project templates. These tools address two different needs. Existing repositories need updates, while new services can start with the current conventions."),
                ("What I would check for your migration",
                "I would start with a sample of repositories that differ in age, build tools and ownership. Before extending the rollout, we would check the proposed changes, test results and recovery procedure with the owners."),
            ],
            related: ("/#services", "Explore services"),
        },
        Page {
            path: "/fr/realisations/peaksys",
            title: "Peaksys · Mettre à jour plus de 1 700 dépôts",
            summary: "Chez Peaksys, filiale tech de Cdiscount, je travaille sur les outils des développeurs, du portail Backstage à Shepherd, qui gère les mises à jour de plus de 1 700 dépôts.",
            sections: &[
                ("Un changement, plusieurs équipes à coordonner",
                "Une convention commune évolue. Quels services sont concernés ? Qui peut valider la modification ? Quand chaque équipe répète le même changement à la main, il devient difficile de savoir ce qui reste à faire."),
                ("Le rôle de Shepherd",
                "Shepherd centralise la gestion et la mise à jour des dépôts. Chez Peaksys, je travaille aussi sur les plugins Backstage, le catalogue de services et les modèles de projets. Les deux approches se complètent. On peut faire évoluer le parc existant et donner aux nouveaux projets les bonnes conventions dès leur création."),
                ("Comment aborder votre migration ?",
                "Je commencerais par un échantillon de dépôts d’âges différents, avec plusieurs chaînes de compilation et responsables. Avant de généraliser la transformation, nous vérifierions ensemble les modifications proposées, les tests et la procédure de retour en arrière."),
            ],
            related: ("/fr#services", "Découvrir les offres"),
        },
    ],
    [
        Page {
            path: "/work/hellowork",
            title: "HelloWork · From TypeScript to AWS",
            summary: "At HelloWork I worked across product features, infrastructure and deployment from October 2024 to October 2025.",
            sections: &[
                ("Follow the feature",
                "A change to a Node.js service can also require a new cloud resource. Working on both sides meant I could follow the feature from the TypeScript implementation through deployment."),
                ("Describe the infrastructure",
                "I worked on AWS resources with CloudFormation and on continuous integration and delivery pipelines. Infrastructure definitions live in files that can be reviewed along with the application code."),
                ("A useful first exercise",
                "Pick the last release that needed a manual operation. Write down who performed it, what they checked and how they knew it had succeeded. That is a practical starting point for a pipeline change."),
            ],
            related: ("/#services", "Explore services"),
        },
        Page {
            path: "/fr/realisations/hellowork",
            title: "HelloWork · Du code TypeScript à AWS",
            summary: "Chez HelloWork, d’octobre 2024 à octobre 2025, je suis intervenu sur les fonctionnalités produit, l’infrastructure et les déploiements.",
            sections: &[
                ("Suivre une fonctionnalité jusqu’en production",
                "Modifier un service Node.js peut exiger une nouvelle ressource dans le cloud. En travaillant sur les deux volets, je pouvais suivre la fonctionnalité depuis le code TypeScript jusqu’à son déploiement."),
                ("Décrire l’infrastructure dans le code",
                "J’ai travaillé sur les ressources AWS avec CloudFormation et sur les chaînes d’intégration et de livraison continues. Les fichiers de configuration permettent de relire les changements d’infrastructure en même temps que le code produit."),
                ("Par où commencer dans votre équipe ?",
                "Reprenez la dernière livraison qui a nécessité une opération manuelle. Qui est intervenu ? Avec quels contrôles ? Comment la personne a-t-elle vérifié le résultat ? Vous avez la première étape à automatiser."),
            ],
            related: ("/fr#services", "Découvrir les offres"),
        },
    ],
];
