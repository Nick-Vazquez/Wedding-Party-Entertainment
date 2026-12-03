// Reads searchParams (the stray ?code= check below) during render, which
// cacheComponents refuses to prerender without this — same fix already
// applied to the other dynamic routes in this app.
export const instant = false;

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>
}) {
  // A stray ?code= here means a Supabase auth redirect landed on the root
  // instead of /auth/callback (misconfigured redirect allow-list) — the PKCE
  // code was never exchanged, so the visitor is NOT signed in. Tell them
  // instead of silently showing the generic landing page.
  const { code } = await searchParams;

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-background">
      <main className="w-full max-w-3xl px-6 py-12 sm:px-14 sm:py-28 flex flex-col items-start">
        <h1 className="text-3xl font-semibold tracking-tight">DJ Live Trivia</h1>
        {code && (
          <p role="alert" className="text-destructive">
            Sign-in didn&apos;t go through. Please{" "}
            <a href="/dj/login">try the magic link again</a>.
          </p>
        )}
        <p className="text-muted-foreground">
          DJs: <a href="/dj">manage your events</a>. Guests: scan the table QR
          code or go to <code>/event/</code> plus the session code your DJ gave
          you.
        </p>
      </main>
    </div>
  );
}
