export default function Home() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-4xl flex-col px-4 py-8">
      <header>
        <h1 className="text-xl font-bold tracking-tight">持分の検算（mochibun-calc）</h1>
        <p className="mt-2 text-sm text-ink-muted">
          不動産の共有持分を、登記の表記のまま入力して検算するツール。
        </p>
      </header>
    </div>
  );
}
