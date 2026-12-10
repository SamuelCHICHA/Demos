import type { rulebookRules } from "./schema";

type RuleInput = Pick<
  typeof rulebookRules.$inferInsert,
  "number" | "title" | "description"
>;

/** The rulebook approved for the Paris pilot. */
export const rulebook: RuleInput[] = [
  {
    number: 1,
    title: "Pas d’insultes",
    description:
      "Critiquez les idées, jamais les personnes. Les attaques personnelles, les moqueries et les injures sont supprimées.",
  },
  {
    number: 2,
    title: "Pas de discrimination",
    description:
      "Aucun contenu qui rabaisse des personnes en raison de leur origine, de leur nationalité, de leur religion, de leur genre, de leur orientation sexuelle, de leur handicap, de leur âge ou de toute caractéristique similaire.",
  },
  {
    number: 3,
    title: "Sourcez vos affirmations",
    description:
      "Appuyez vos affirmations factuelles sur autant de sources que possible, sous forme de liens. Une affirmation sans source reçoit l’étiquette « source nécessaire » et peut être contestée par une note de la communauté ; elle n’est pas supprimée pour cette seule raison.",
  },
  {
    number: 4,
    title: "Pas de menaces ni d’appels à la violence",
    description:
      "Les menaces, l’intimidation et les appels à la violence sont supprimés.",
  },
  {
    number: 5,
    title: "Pas d’informations personnelles",
    description:
      "Ne publiez pas d’informations personnelles sur d’autres personnes, comme des adresses, des numéros de téléphone ou des photos privées.",
  },
  {
    number: 6,
    title: "Pas de spam ni de publicité",
    description:
      "Pas de spam, pas de publicité, et pas de copie d’une proposition existante.",
  },
  {
    number: 7,
    title: "Restez dans le sujet",
    description:
      "Une proposition doit concerner le niveau et le territoire où elle est publiée, et ne doit pas viser une personne privée nommée.",
  },
  {
    number: 8,
    title: "Rien d’illégal en droit français",
    description:
      "Par exemple la diffamation, l’incitation à la haine ou le négationnisme.",
  },
];
