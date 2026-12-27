import Link from "next/link";
import buttons from "@/components/ui/button.module.css";
import styles from "./not-found.module.css";

// Replaces Next's built-in page, whose inline styles the Content-Security-Policy blocks.
export default function NotFound() {
  return (
    <main className={styles.page}>
      <h1>Page not found</h1>
      <p>There is nothing at this address.</p>
      <Link href="/" className={buttons.quiet}>
        Go to the start
      </Link>
    </main>
  );
}
