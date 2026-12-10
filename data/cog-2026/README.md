# Code officiel géographique 2026

Official list of French régions, départements and communes on
1 January 2026, published by INSEE.

- Source: <https://www.insee.fr/fr/information/8740222>
- Files: `v_region_2026.csv`, `v_departement_2026.csv`, `v_commune_2026.csv`
  (UTF-8, unchanged)
- Licence: [Licence Ouverte / Open Licence 2.0](https://www.etalab.gouv.fr/licence-ouverte-open-licence/)
  (Etalab). Source: INSEE, Code officiel géographique 2026.

`pnpm db:seed` reads these files to build the areas tree. Update them once a
year when INSEE publishes a new edition.
