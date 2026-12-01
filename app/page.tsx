import styles from "./page.module.css";

export default function Home() {
  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <h1>DJ Live Trivia</h1>
        <p>
          DJs: <a href="/dj">manage your events</a>. Guests: scan the table QR
          code or enter the session code your DJ gave you at <code>/play</code>.
        </p>
      </main>
    </div>
  );
}
