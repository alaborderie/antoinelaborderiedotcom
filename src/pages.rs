use super::{render, JsonLd, Router, Template, ASSET_VERSION, LAST_MODIFIED, SITE_URL};
use axum::{response::Redirect, routing::get};
use std::fmt::Write as _;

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
    posthog_key: Option<&'static str>,
    is_french: bool,
    page: &'static Page,
    en: &'static str,
    fr: &'static str,
    json_ld: JsonLd<String>,
}

/// Quotes a value for a JSON string inside a script element.
fn json(value: &str) -> String {
    let mut quoted = String::with_capacity(value.len() + 2);
    quoted.push('"');
    for ch in value.chars() {
        match ch {
            '"' => quoted.push_str("\\\""),
            '\\' => quoted.push_str("\\\\"),
            '\u{08}' => quoted.push_str("\\b"),
            '\u{0c}' => quoted.push_str("\\f"),
            '\n' => quoted.push_str("\\n"),
            '\r' => quoted.push_str("\\r"),
            '\t' => quoted.push_str("\\t"),
            ch if ch <= '\u{1f}' => {
                write!(quoted, "\\u{:04x}", ch as u32).expect("writing to a String cannot fail");
            }
            '<' => quoted.push_str("\\u003c"),
            '>' => quoted.push_str("\\u003e"),
            '&' => quoted.push_str("\\u0026"),
            '\u{2028}' => quoted.push_str("\\u2028"),
            '\u{2029}' => quoted.push_str("\\u2029"),
            ch => quoted.push(ch),
        }
    }
    quoted.push('"');
    quoted
}

/// Describes a detail page: its place in the site and what it presents.
fn structured_data(page: &Page, is_french: bool) -> String {
    let (home, lang) = if is_french {
        ("/fr", "fr")
    } else {
        ("/", "en")
    };
    let url = json(&format!("{SITE_URL}{}", page.path));
    let name = json(page.title);
    let description = json(page.summary);
    let person = format!(
        r#"{{"@type":"Person","@id":"{SITE_URL}/#person","name":"Antoine Laborderie","url":"{SITE_URL}{home}"}}"#
    );
    let subject = if page.path.contains("/guides/")
        || page.path.starts_with("/work/")
        || page.path.starts_with("/fr/realisations/")
    {
        format!(
            r#"{{"@type":"Article","headline":{name},"description":{description},"mainEntityOfPage":{url},"inLanguage":"{lang}","dateModified":"{LAST_MODIFIED}","image":"{SITE_URL}/static/og-image.png?v={ASSET_VERSION}","author":{person}}}"#
        )
    } else if matches!(page.path, "/experience" | "/fr/parcours") {
        format!(
            r#"{{"@type":"ProfilePage","name":{name},"description":{description},"url":{url},"inLanguage":"{lang}","dateModified":"{LAST_MODIFIED}","mainEntity":{person}}}"#
        )
    } else {
        format!(
            r#"{{"@type":"Service","name":{name},"description":{description},"url":{url},"areaServed":"FR","provider":{person}}}"#
        )
    };
    format!(
        r#"{{"@context":"https://schema.org","@graph":[{{"@type":"BreadcrumbList","itemListElement":[{{"@type":"ListItem","position":1,"name":"Antoine Laborderie","item":"{SITE_URL}{home}"}},{{"@type":"ListItem","position":2,"name":{name},"item":{url}}}]}},{subject}]}}"#
    )
}

pub fn routes() -> Router<super::Settings> {
    let mut router = Router::new();
    for [en, fr] in PAGES {
        for page in [en, fr] {
            router = router
                .route(
                    page.path,
                    get(
                        move |axum::extract::State(settings): axum::extract::State<
                            super::Settings,
                        >| async move {
                            render(DetailTemplate {
                                posthog_key: settings.posthog_key,
                                styles: include_str!("../static/styles.css"),
                                is_french: page.path == fr.path,
                                page,
                                en: en.path,
                                fr: fr.path,
                                json_ld: JsonLd::new(structured_data(page, page.path == fr.path)),
                            })
                        },
                    ),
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
            title: "Peaksys · 9,000 repositories in under an hour",
            summary: "At Peaksys, Cdiscount’s technology subsidiary, I extended and then rewrote Shepherd, the tool that analyzes and updates the company’s 9,000 repositories.",
            sections: &[
                ("The starting point: 1,700 repositories",
                "Shepherd’s foundations were in place when I joined. It covered the 1,700 repositories deployed on Kubernetes, and one run took several hours."),
                ("What I did",
                "As the only developer on the product, I opened it to new use cases, then to every repository in the company, on Azure DevOps and GitHub. It can now classify them and change them. But with 9,000 repositories, one run took almost two days. So I rewrote it with a different architecture, infrastructure and language."),
                ("The result",
                "Shepherd goes through every repository each night in under an hour. That is about 50 times faster than before the rewrite."),
                ("Backstage, the other side of the job",
                "I also work on Backstage plugins, the service catalog and project templates. With these templates, a new service follows current conventions from the start."),
            ],
            related: ("/automation", "Migrate your repositories"),
        },
        Page {
            path: "/fr/realisations/peaksys",
            title: "Peaksys · 9 000 dépôts traités en moins d’une heure",
            summary: "Chez Peaksys, filiale tech de Cdiscount, j’ai étendu puis réécrit Shepherd, l’outil qui analyse et met à jour les 9 000 dépôts de l’entreprise.",
            sections: &[
                ("Au départ, 1 700 dépôts couverts",
                "À mon arrivée, le socle de Shepherd existait déjà. Il couvrait les 1 700 dépôts déployés sur Kubernetes, et un passage durait plusieurs heures."),
                ("Ce que j’ai fait",
                "Seul sur le produit, je l’ai ouvert à de nouveaux usages, puis à tous les dépôts de l’entreprise, sur Azure DevOps et GitHub. Il sait maintenant les qualifier et les modifier. Mais avec 9 000 dépôts, un passage prenait presque deux jours. Je l’ai donc réécrit avec une autre architecture, une autre infrastructure et un autre langage."),
                ("Le résultat",
                "Shepherd traite tous les dépôts chaque nuit, en moins d’une heure. C’est environ 50 fois plus rapide qu’avant la réécriture."),
                ("Backstage, l’autre volet de la mission",
                "Je travaille aussi sur les plugins Backstage, le catalogue de services et les modèles de projets. Avec ces modèles, un nouveau service suit les conventions en vigueur dès sa création."),
            ],
            related: ("/fr/automatisation", "Migrer vos dépôts"),
        },
    ],
    [
        Page {
            path: "/work/hellowork",
            title: "HelloWork · AWS infrastructure and AI",
            summary: "At HelloWork, from October 2024 to October 2025, I mostly worked on AWS infrastructure. I also helped add an AI feature to the product.",
            sections: &[
                ("Describe the infrastructure in code",
                "Most of my work was on AWS. I defined resources with CloudFormation and worked on continuous integration and delivery pipelines. Infrastructure changes can then be reviewed along with the application code."),
                ("Add AI to the product",
                "I helped build the interview practice tool, where AI plays the recruiter. I mainly worked on the AI side."),
                ("Follow a feature to production",
                "A change to a Node.js service can also require a new cloud resource. Working on both sides meant I could follow the feature from the TypeScript code through deployment."),
            ],
            related: ("/ai-integration", "Add an AI feature"),
        },
        Page {
            path: "/fr/realisations/hellowork",
            title: "HelloWork · Infrastructure AWS et IA",
            summary: "Chez HelloWork, d’octobre 2024 à octobre 2025, j’ai surtout travaillé sur l’infrastructure AWS. J’ai aussi participé à l’ajout d’une fonctionnalité IA au produit.",
            sections: &[
                ("Décrire l’infrastructure dans le code",
                "La plus grande part de ma mission portait sur AWS. J’ai décrit les ressources avec CloudFormation et travaillé sur les chaînes d’intégration et de livraison continues. Les changements d’infrastructure se relisent ainsi en même temps que le code produit."),
                ("Ajouter de l’IA au produit",
                "J’ai participé à la création de l’outil d’entraînement aux entretiens d’embauche, où l’IA joue le recruteur. J’ai surtout travaillé sur la partie IA."),
                ("Suivre une fonctionnalité jusqu’en production",
                "Modifier un service Node.js peut exiger une nouvelle ressource dans le cloud. En travaillant sur les deux volets, je pouvais suivre la fonctionnalité depuis le code TypeScript jusqu’à son déploiement."),
            ],
            related: ("/fr/integration-ia", "Ajouter une fonctionnalité IA"),
        },
    ],
    [
        Page {
            path: "/devex-audit",
            title: "Developer experience and AI audit",
            summary: "Identify bottlenecks between commit and release. Get a diagnosis and a prioritized action plan.",
            sections: &[
                ("Where we start",
                "We pick a recent change and follow it with your team from the first commit through deployment, separating active work from waiting time."),
                ("What you get",
                "A workflow map, documented friction points and actions ranked by effort and impact. We agree on a measure of progress for the first action."),
                ("Do we need to use AI already?",
                "No. If tests are waiting for an available environment, that comes first. I recommend an agent only where there is a specific task for it."),
            ],
            related: ("/work/hellowork", "Case study · HelloWork"),
        },
        Page {
            path: "/fr/audit-devex",
            title: "Audit DevEx et IA",
            summary: "Repérez les étapes qui bloquent vos livraisons. Je vous remets un diagnostic et une feuille de route par ordre de priorité.",
            sections: &[
                ("Point de départ",
                "Choisissons une modification récente. Je la suis avec votre équipe du premier commit au déploiement, en distinguant le temps de travail du temps d’attente."),
                ("Ce que je livre",
                "Une cartographie des étapes, les points de friction documentés et une liste d’actions classées par effort et impact. Pour la première action, nous définissons ensemble un indicateur de suivi."),
                ("Faut-il déjà utiliser l’IA ?",
                "Non. Si les tests attendent un environnement disponible, il faut d’abord traiter cette attente. Je propose un agent uniquement lorsqu’il existe une tâche précise à lui confier."),
            ],
            related: ("/fr/realisations/hellowork", "Voir le cas HelloWork"),
        },
    ],
    [
        Page {
            path: "/agentic-coding",
            title: "AI coding agents for engineering teams",
            summary: "Delegate a first review pass or documentation updates. I configure the rules and train your team.",
            sections: &[
                ("Where we start",
                "We choose a pilot repository, representative changes and examples of the comments your team actually wants to receive."),
                ("What you get",
                "Versioned instructions, a repository-specific agent, tool integrations and a half-day workshop with repeatable examples."),
                ("Who approves the code?",
                "Your team owns the merge decision. We test suggestions against known examples and remove noisy rules before wider adoption."),
            ],
            related: ("/work/peaksys", "Case study · Peaksys"),
        },
        Page {
            path: "/fr/agentic-coding",
            title: "Agents IA pour équipes de développement",
            summary: "Confiez à un agent une première passe de revue ou la mise à jour des docs. Je configure les règles et forme votre équipe.",
            sections: &[
                ("Point de départ",
                "Sur un dépôt pilote, nous sélectionnons des changements représentatifs et les remarques que votre équipe veut réellement recevoir."),
                ("Ce que je livre",
                "Des consignes versionnées, un agent configuré pour le dépôt, une intégration aux outils nécessaires et une demi-journée de formation. Les développeurs repartent avec des exemples à rejouer."),
                ("Qui valide le code ?",
                "L’équipe garde la décision de fusion. Lors du pilote, nous vérifions les suggestions sur des exemples connus et retirons les règles qui produisent trop de bruit."),
            ],
            related: ("/fr/realisations/peaksys", "Voir le cas Peaksys"),
        },
    ],
    [
        Page {
            path: "/ai-integration",
            title: "AI integration for your application",
            summary: "Test a specific use case with real users. I deliver a working first version inside your application.",
            sections: &[
                ("Where we start",
                "For a support classification feature, bring anonymized examples and expected categories. We identify the mistakes that require human review."),
                ("What you get",
                "A usable interface, backend integration and a test set. Documentation covers both normal usage and what happens when the service fails."),
                ("How can we control costs?",
                "We estimate cost per request on a sample and multiply it by expected volume. We agree on spending limits and a fallback."),
            ],
            related: ("/work/hellowork", "Case study · HelloWork"),
        },
        Page {
            path: "/fr/integration-ia",
            title: "Intégration IA dans votre application",
            summary: "Testez un usage précis avec vos utilisateurs. Je livre une première version intégrée à votre application.",
            sections: &[
                ("Point de départ",
                "Prenons la classification d’une demande de support. Vous apportez des exemples anonymisés et les catégories attendues. Ensemble, nous identifions les erreurs qui nécessitent une intervention humaine."),
                ("Ce que je livre",
                "Un parcours utilisable dans votre interface, une intégration côté serveur et un jeu de tests. Je documente le fonctionnement et le comportement prévu en cas d’échec."),
                ("Comment maîtriser le coût ?",
                "Nous estimons le coût par demande sur un échantillon avant de le multiplier par le volume attendu. Nous prévoyons un plafond et une solution de repli."),
            ],
            related: ("/fr/realisations/hellowork", "Voir le cas HelloWork"),
        },
    ],
    [
        Page {
            path: "/backstage",
            title: "Freelance Backstage consultant",
            summary: "Give teams one place to find service ownership, documentation and tooling.",
            sections: &[
                ("Where we start",
                "We choose a few services and verify which sources reliably identify owners, repositories and environments."),
                ("What you get",
                "A catalog connected to your sources, access controls and a service template. I walk maintainers through adding another service."),
                ("Do we need every repository listed?",
                "Start with one team and a frequent task such as finding documentation and dashboards for a service during an incident."),
            ],
            related: ("/work/peaksys", "Case study · Peaksys"),
        },
        Page {
            path: "/fr/backstage",
            title: "Consultant Backstage freelance",
            summary: "Donnez aux équipes un endroit pour trouver le responsable d’un service, sa documentation et ses outils.",
            sections: &[
                ("Point de départ",
                "Nous choisissons quelques services et vérifions où se trouvent les informations fiables sur leurs propriétaires, dépôts et environnements."),
                ("Ce que je livre",
                "Un catalogue alimenté par vos sources, les droits d’accès et un modèle de création de service. Je montre aux mainteneurs comment ajouter un autre service."),
                ("Faut-il référencer tous les dépôts ?",
                "On peut démarrer avec une équipe et un parcours fréquent, par exemple retrouver la documentation et le tableau de bord d’un service en incident."),
            ],
            related: ("/fr/realisations/peaksys", "Voir le cas Peaksys"),
        },
    ],
    [
        Page {
            path: "/automation",
            title: "Multi-repository migration automation",
            summary: "Migrate in batches with a repeatable transformation, validation checks and a recovery plan.",
            sections: &[
                ("Where we start",
                "We identify exceptions, archived projects and configuration variants. A pilot batch covers the main cases."),
                ("What you get",
                "A repeatable script, a preview of proposed edits and a per-repository report. Exceptions stay visible to owners."),
                ("Can we avoid changing everything at once?",
                "We review a small batch and verify the tests before starting the next one. If a batch fails, the report identifies the repositories to revisit."),
            ],
            related: ("/work/peaksys", "Case study · Peaksys"),
        },
        Page {
            path: "/fr/automatisation",
            title: "Automatisation des migrations multi-dépôts",
            summary: "Appliquez un changement commun par lots. Je prépare la transformation, les contrôles et la procédure de reprise.",
            sections: &[
                ("Point de départ",
                "À partir de la liste des dépôts, nous isolons les exceptions, les projets archivés et les variantes de configuration. Un premier lot couvre les principaux cas."),
                ("Ce que je livre",
                "Un script relançable, un aperçu des changements avant écriture et un bilan par dépôt. Les exceptions restent visibles pour les équipes responsables."),
                ("Comment éviter de tout modifier en une fois ?",
                "Nous faisons relire un petit lot de modifications, vérifions les tests puis décidons du lot suivant. En cas d’échec, le rapport permet de cibler les dépôts à reprendre."),
            ],
            related: ("/fr/realisations/peaksys", "Voir le cas Peaksys"),
        },
    ],
    [
        Page {
            path: "/full-stack-developer",
            title: "Freelance full-stack developer in Bordeaux",
            summary: "From React to the API and deployment, I build an end-to-end feature your users can try.",
            sections: &[
                ("Where we start",
                "We agree on one user journey and its data requirements. On Drivn I worked across the React frontend, Python backend and operations."),
                ("What you get",
                "A responsive interface, tested API, deployment instructions and a handover session. I can also work in your TypeScript and Node.js codebase."),
                ("Can you take over an existing product?",
                "Yes. I start by running the project and its tests with your team, then propose a first milestone with explicit acceptance criteria."),
            ],
            related: ("/work/hellowork", "Case study · HelloWork"),
        },
        Page {
            path: "/fr/developpeur-fullstack",
            title: "Développeur full stack freelance à Bordeaux",
            summary: "De React à l’API et au déploiement, je développe un parcours complet que vos utilisateurs peuvent essayer.",
            sections: &[
                ("Point de départ",
                "Nous sélectionnons le premier parcours à livrer et les données nécessaires. Sur Drivn, mon périmètre allait du frontend React au backend Python et à l’exploitation."),
                ("Ce que je livre",
                "Une interface responsive, une API testée, une procédure de déploiement et une démonstration de prise en main. Je peux aussi intervenir dans votre base TypeScript et Node.js."),
                ("Pouvez-vous reprendre un produit existant ?",
                "Oui. Je commence par exécuter le projet et ses tests avec votre équipe, puis je vous propose un premier lot avec des critères de validation explicites."),
            ],
            related: ("/fr/realisations/hellowork", "Voir le cas HelloWork"),
        },
    ],
    [
        Page {
            path: "/experience",
            title: "Experience and side projects",
            summary: "I have spent over eight years building business software, shipping applications and improving the tools developers use every day.",
            sections: &[
                ("Since 2025 · Peaksys",
                "I work on developer tooling for the whole technology organization. I extended Shepherd to 9,000 repositories, then rewrote it to go through them in under an hour. I also work on Backstage plugins, Kubernetes, and AI-assisted review and documentation."),
                ("2024–2025 · HelloWork",
                "I mostly defined AWS infrastructure with CloudFormation. I also worked on TypeScript and Node.js features and helped build an AI interview practice tool."),
                ("2020–2024 · Royal Canin via Galilée",
                "I developed international applications with React, domain-driven design and end-to-end testing."),
                ("Other projects",
                "I worked on the first Cosmo Connected app with React Native and native plugins, the Michel Paris website and the Drivn product from React to Python and operations."),
            ],
            related: ("/#projects", "View case studies"),
        },
        Page {
            path: "/fr/parcours",
            title: "Parcours et projets personnels",
            summary: "Plus de huit ans de développement entre applications métier, mise en production et amélioration des outils du quotidien des développeurs.",
            sections: &[
                ("Depuis 2025 · Peaksys",
                "Je travaille sur les outils des développeurs de toute la DSI. J’ai étendu Shepherd à 9 000 dépôts, puis je l’ai réécrit pour qu’il les traite en moins d’une heure. Mes autres sujets sont les plugins Backstage, Kubernetes, et la revue de code et la documentation assistées par IA."),
                ("2024–2025 · HelloWork",
                "J’ai surtout décrit l’infrastructure AWS avec CloudFormation. J’ai aussi développé des fonctionnalités TypeScript et Node.js, et participé à la création d’un outil IA d’entraînement aux entretiens."),
                ("2020–2024 · Royal Canin via Galilée",
                "J’ai développé des applications internationales en React avec une approche orientée métier et des tests de bout en bout."),
                ("Autres projets",
                "J’ai travaillé sur la première application Cosmo Connected avec React Native et des plugins natifs, le site Michel Paris et le produit Drivn, du frontend React au backend Python et à l’exploitation."),
            ],
            related: ("/fr#projects", "Voir les cas concrets"),
        },
    ],
    [
        Page {
            path: "/guides/ai-feature-cost",
            title: "What does an AI feature cost?",
            summary: "Separate implementation, per-request cost and human review time before comparing quotes.",
            sections: &[
                ("Price one workflow",
                "For a suggested support reply, include the knowledge base connection, permissions, editing interface and tests. Which pieces already exist?"),
                ("Estimate usage",
                "Imagine 2,000 monthly requests at €0.02 per call. One call each costs €40. Two retries on one in four requests bring that to €60 before hosting and maintenance. These are illustrative figures."),
                ("Test the economics",
                "On a small sample, count accepted, corrected and rejected answers. Divide total cost including review by usable answers and compare with your current workflow."),
            ],
            related: ("/ai-integration", "Build an AI feature"),
        },
        Page {
            path: "/fr/guides/cout-integration-ia",
            title: "Combien coûte une fonctionnalité IA ?",
            summary: "Pour comparer deux devis, séparez la conception, le coût de chaque requête et le temps de vérification humaine.",
            sections: &[
                ("Chiffrer un parcours",
                "Pour une suggestion de réponse au support, le travail comprend la connexion à la base documentaire, les droits d’accès, l’interface de correction et les tests. Demandez quels éléments sont déjà disponibles."),
                ("Calculer le coût d’usage",
                "Exemple fictif avec 2 000 demandes par mois à 0,02 € par appel. Un appel par demande représente 40 € par mois. Deux essais supplémentaires sur une demande sur quatre portent ce montant à 60 €, avant hébergement et maintenance."),
                ("Tester avant de généraliser",
                "Mesurez sur un petit échantillon le nombre de réponses conservées, corrigées et rejetées. Divisez le coût total, relecture incluse, par le nombre de réponses utilisables. Comparez avec votre processus actuel."),
            ],
            related: ("/fr/integration-ia", "Intégrer une fonctionnalité IA"),
        },
    ],
    [
        Page {
            path: "/guides/coding-agents",
            title: "How do you introduce a coding agent?",
            summary: "A useful pilot needs one repository, one task and a stopping rule.",
            sections: &[
                ("Choose a verifiable task",
                "Try finding documentation affected by a configuration change. Prepare historical changes and expected corrections, including one change with no impact on documentation."),
                ("Compare like for like",
                "Ask the agent to identify the page and paragraph. Record misses, false alarms and verification time. Review the results with the documentation owner."),
                ("Decide what comes next",
                "If verification takes longer than the initial search, narrow the scope. Otherwise try suggestions during live reviews. The team keeps final approval."),
            ],
            related: ("/agentic-coding", "Set up a pilot"),
        },
        Page {
            path: "/fr/guides/agents-de-code",
            title: "Comment introduire un agent de code dans une équipe ?",
            summary: "Un premier pilote utile tient dans un dépôt, une tâche et une règle pour savoir quand arrêter.",
            sections: &[
                ("Choisir une tâche vérifiable",
                "Par exemple, quand une option de configuration change, retrouver la documentation à corriger. Préparez quelques anciennes modifications avec leur correction attendue, dont une sans impact documentaire."),
                ("Comparer sur les mêmes exemples",
                "Demandez à l’agent de signaler la page et le paragraphe concernés. Notez les oublis, les alertes inutiles et le temps de vérification. Faites relire ces résultats par la personne qui maintient la documentation."),
                ("Décider de la suite",
                "Si la vérification prend plus de temps que la recherche initiale, réduisez le périmètre. Sinon, proposez une suggestion sur les prochaines revues. L’équipe garde la validation finale."),
            ],
            related: ("/fr/agentic-coding", "Configurer un pilote"),
        },
    ],
    [
        Page {
            path: "/guides/choosing-backstage",
            title: "Does your team need Backstage?",
            summary: "Before committing to a portal, measure how difficult it is to find reliable service information.",
            sections: &[
                ("Run a small test",
                "Ask someone unfamiliar with a service to find its owner, documentation and dashboard. Count links opened and conflicting answers."),
                ("Identify the source",
                "If the data exists in different formats, a shared catalog could help. If nobody knows who owns the service, assign that responsibility first."),
                ("Limit the pilot",
                "Connect one service family. Repeat the test with someone new and account for the work required to keep records up to date."),
            ],
            related: ("/backstage", "Build a portal"),
        },
        Page {
            path: "/fr/guides/choisir-backstage",
            title: "Votre équipe a-t-elle besoin de Backstage ?",
            summary: "Avant de choisir un portail, mesurez la difficulté à retrouver une information fiable sur un service.",
            sections: &[
                ("Faire un test concret",
                "Demandez à une personne qui ne connaît pas le service de trouver son propriétaire, sa documentation et son tableau de bord. Notez le nombre de liens ouverts et les informations contradictoires."),
                ("Repérer la source du problème",
                "Si chaque dépôt possède déjà ces données, mais sous des formats différents, un catalogue commun peut aider. Si personne ne sait qui maintient le service, commencez par attribuer cette responsabilité."),
                ("Fixer une limite au pilote",
                "Intégrez une famille de services, puis refaites le test avec une nouvelle personne. Comparez aussi le temps nécessaire pour tenir les fiches à jour."),
            ],
            related: ("/fr/backstage", "Construire un portail"),
        },
    ],
    [
        Page {
            path: "/guides/migrating-repositories",
            title: "How do you migrate hundreds of repositories?",
            summary: "Start with an inventory that explains what will change and what will stay on hold.",
            sections: &[
                ("Classify before editing",
                "For a Node.js change, compare versions in project files, container images and pipelines. Separate archived projects and conflicting declarations."),
                ("Build a representative batch",
                "Choose one example per configuration. Preview the changes, run tests and repeat the transformation. A migrated project should produce no additional diff."),
                ("Track exceptions",
                "Record the original version, review link, status and owner per repository. Pause the rollout when several projects fail the same way and fix the transformation before resuming."),
            ],
            related: ("/work/peaksys", "The Peaksys case study"),
        },
        Page {
            path: "/fr/guides/migration-multi-depots",
            title: "Comment migrer des centaines de dépôts ?",
            summary: "Le premier livrable d’une migration est un inventaire qui explique ce qui sera modifié et ce qui restera en attente.",
            sections: &[
                ("Classer avant de transformer",
                "Pour un changement de version de Node.js, cherchez les versions déclarées dans les fichiers du projet, les images de conteneur et les pipelines. Séparez les dépôts archivés et ceux dont les versions divergent."),
                ("Construire un lot représentatif",
                "Choisissez un exemple de chaque configuration. Prévisualisez le changement, faites tourner les tests puis rejouez la transformation. Une deuxième exécution sur un dépôt déjà migré ne devrait produire aucune différence."),
                ("Suivre les exceptions",
                "Pour chaque dépôt, conservez la version initiale, le lien vers la modification, son état et un responsable. Arrêtez la vague si le même échec apparaît sur plusieurs projets et corrigez la transformation avant de reprendre."),
            ],
            related: ("/fr/realisations/peaksys", "Le cas Peaksys"),
        },
    ],
    [
        Page {
            path: "/guides/ai-roi",
            title: "How do you evaluate the return on AI coding tools?",
            summary: "Measure time to an accepted result, including revisions and review.",
            sections: &[
                ("Compare a specific task",
                "Select two sets of similar changes. Track authoring time, review and post-release rework. Vary test order to account for learning."),
                ("Include hidden costs",
                "Imagine 40 reviews per month. Saving ten minutes of writing but spending seven more on verification frees two hours a month. Compare their value with licensing and maintenance."),
                ("Check quality",
                "Track post-release defects and ignored comments. Extend the pilot if the tasks are too different or too infrequent to support a decision."),
            ],
            related: ("/devex-audit", "Request an audit"),
        },
        Page {
            path: "/fr/guides/roi-ia",
            title: "Comment évaluer le retour sur investissement des assistants IA ?",
            summary: "Mesurez le temps nécessaire pour obtenir un résultat accepté, en incluant les corrections et la relecture.",
            sections: &[
                ("Comparer une tâche précise",
                "Prenez deux séries de changements similaires. Pour chacune, relevez le temps de rédaction, le temps de revue et les reprises après livraison. Faites varier l’ordre du test pour limiter l’effet de découverte."),
                ("Inclure les coûts cachés",
                "Exemple fictif pour 40 revues par mois. Gagner dix minutes de rédaction et en perdre sept en vérification libère deux heures par mois. Comparez leur valeur au prix des licences et au temps de maintenance."),
                ("Surveiller la qualité",
                "Suivez aussi les défauts après livraison et les remarques ignorées. Si les tâches testées sont trop différentes ou trop rares, prolongez le pilote avant de conclure."),
            ],
            related: ("/fr/audit-devex", "Demander un audit"),
        },
    ],
];

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn json_escapes_script_delimiters_and_control_characters() {
        assert_eq!(
            json("</script><script>alert(1)</script>"),
            "\"\\u003c/script\\u003e\\u003cscript\\u003ealert(1)\\u003c/script\\u003e\""
        );
        assert_eq!(
            json("quote\" slash\\ line\n tab\t amp& sep\u{2028}\u{2029}"),
            "\"quote\\\" slash\\\\ line\\n tab\\t amp\\u0026 sep\\u2028\\u2029\""
        );
        assert_eq!(json("\u{01}\u{08}\u{0c}\r"), "\"\\u0001\\b\\f\\r\"");
    }

    #[test]
    fn structured_data_keeps_dynamic_text_inside_json_strings() {
        let page = Page {
            path: "/work/test",
            title: "Title </script><script>alert(1)</script> \"quoted\"",
            summary: "Line one\nLine two & <tag>",
            sections: &[],
            related: ("/", "Related"),
        };
        let data = structured_data(&page, false);
        assert!(!data.contains('<'));
        assert!(!data.contains('>'));
        assert!(!data.contains('&'));
        let value: serde_json::Value = serde_json::from_str(&data).unwrap();
        assert_eq!(value["@graph"][0]["itemListElement"][1]["name"], page.title);
        assert_eq!(value["@graph"][1]["description"], page.summary);
    }
}
