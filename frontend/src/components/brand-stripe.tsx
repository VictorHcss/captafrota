import styles from "./brand-stripe.module.css";

/** Faixa nas cores da marca. Elemento decorativo. */
export function BrandStripe({ height = 4 }: { height?: number }) {
  return <span className={styles.stripe} style={{ height }} aria-hidden />;
}
