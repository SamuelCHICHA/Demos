import { searchCommunes } from "@/db/home-areas";

/** Suggestions for the commune field: GET /api/communes?q=saint etienne */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q") ?? "";
  const communes = await searchCommunes(query);

  return Response.json(communes, {
    // Public data that changes once a year: let browsers keep it a day.
    headers: { "Cache-Control": "public, max-age=86400" },
  });
}
