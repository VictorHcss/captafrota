import styles from "./logo.module.css";

/**
 * Marca do sistema: símbolo (public/brand/captafrota.svg) + nome do produto.
 *
 * - `tile`: o símbolo vai sobre um quadrado branco arredondado,
 *   para manter o contraste em fundos escuros (barra lateral, login).
 * - `withText`: mostra o nome do produto ao lado.
 */
export function Logo({
  size = 32,
  withText = true,
  tile = true,
}: {
  size?: number;
  withText?: boolean;
  tile?: boolean;
}) {
  const symbol = (
    // eslint-disable-next-line @next/next/no-img-element -- SVG estático; otimização não se aplica
    <img
      src="/brand/captafrota.svg"
      alt=""
      width={tile ? Math.round(size * 0.72) : size}
      height={tile ? Math.round(size * 0.72) : size}
      className={styles.symbol}
    />
  );
  return (
    <span className={styles.logo}>
      {tile ? (
        <span
          className={styles.tile}
          style={{ width: size, height: size, borderRadius: Math.round(size * 0.28) }}
          aria-hidden
        >
          {symbol}
        </span>
      ) : (
        <span aria-hidden>{symbol}</span>
      )}
      {withText && (
        <span className={styles.text}>
          <span className={styles.name}>
            Capta<strong>Frota</strong>
          </span>
          <span className={styles.tagline}>Do posto ao cliente</span>
        </span>
      )}
    </span>
  );
}
