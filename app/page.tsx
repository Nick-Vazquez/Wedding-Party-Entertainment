import styles from "./page.module.css";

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
    <div className={styles.page}>
      <main className={styles.main}>
        <h1>DJ Live Trivia</h1>
        {code && (
          <p role="alert">
            Sign-in didn&apos;t go through. Please{" "}
            <a href="/dj/login">try the magic link again</a>.
          </p>
        )}
        <p>
          DJs: <a href="/dj">manage your events</a>. Guests: scan the table QR
          code or go to <code>/event/</code> plus the session code your DJ gave
          you.
        </p>
      </main>
    </div>
  );
}
