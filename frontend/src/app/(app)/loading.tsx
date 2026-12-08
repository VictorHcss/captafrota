import styles from "./dashboard.module.css";

/**
 * Esqueleto exibido na hora enquanto uma página da área logada carrega (convenção do
 * Next: `loading.tsx` envolve a página num <Suspense>). Evita tela em branco.
 */
export default function Loading() {
  return (
    <div className={styles.skeleton} aria-busy="true" aria-label="Carregando">
      <span style={{ width: 260, maxWidth: "70%", height: 30 }} />
      <span style={{ width: 380, maxWidth: "90%", height: 16 }} />
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
          gap: 14,
          marginTop: 20,
        }}
      >
        <span style={{ height: 96 }} />
        <span style={{ height: 96 }} />
        <span style={{ height: 96 }} />
      </div>
      <span style={{ height: 260, marginTop: 14 }} />
    </div>
  );
}
