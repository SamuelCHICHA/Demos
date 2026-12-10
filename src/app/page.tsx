export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 px-6 py-24">
      <h1 className="text-4xl font-semibold tracking-tight text-balance">
        Demos
      </h1>
      <p className="text-lg leading-8 text-pretty">
        Une plateforme ouverte où chacun peut proposer, débattre et voter sur
        les idées qui comptent pour son quartier, sa ville et au-delà.
      </p>
      <p className="text-muted text-base">
        En construction. Premier pilote à Paris.
      </p>
    </main>
  );
}
