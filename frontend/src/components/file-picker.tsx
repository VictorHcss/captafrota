"use client";

import { FileText, ImageIcon, Paperclip, X } from "lucide-react";
import { useRef, useState } from "react";
import { ACCEPT_ATTR, MAX_FILE_MB, MAX_FILES, formatBytes, validateFiles } from "@/lib/leads";
import styles from "./file-picker.module.css";
import ui from "./ui.module.css";

/**
 * Seletor de documentos. O <input type="file"> continua sendo a fonte dos arquivos
 * enviados no formulário; a lista é só a visualização (com remoção individual).
 */
export function FilePicker({
  name = "documents",
  title = "Anexar documentos",
  hint,
  max = MAX_FILES,
}: {
  name?: string;
  title?: string;
  hint?: string;
  /** Quantos arquivos este campo aceita (ex.: 2 cópias do CRLV). */
  max?: number;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const error = files.length
    ? files.length > max
      ? max === 1
        ? "Este campo aceita só 1 arquivo."
        : `Este campo aceita até ${max} arquivos.`
      : validateFiles(files)
    : null;

  function sync(next: File[]) {
    const dt = new DataTransfer();
    next.forEach((f) => dt.items.add(f));
    if (inputRef.current) inputRef.current.files = dt.files;
    setFiles(next);
  }

  return (
    <div className={styles.wrap}>
      <label className={styles.drop}>
        <Paperclip size={20} aria-hidden />
        <span>
          <strong>{title}</strong>
          <span className={ui.hint}>
            {hint ??
              `Cartão CNPJ, contrato social, fotos… PDF ou imagem, até ${MAX_FILE_MB} MB cada (máx. ${max}).`}
          </span>
        </span>
        <input
          ref={inputRef}
          type="file"
          name={name}
          multiple={max > 1}
          accept={ACCEPT_ATTR}
          className="sr-only"
          onChange={(e) => {
            const picked = Array.from(e.target.files ?? []);
            // Acumula com os já escolhidos (no celular cada foto costuma vir separada).
            const merged = max === 1 ? [] : [...files];
            for (const f of picked) {
              if (!merged.some((m) => m.name === f.name && m.size === f.size)) merged.push(f);
            }
            sync(merged);
          }}
        />
      </label>

      {files.length > 0 && (
        <ul className={styles.list}>
          {files.map((f, i) => (
            <li key={`${f.name}-${f.size}`}>
              {f.type.startsWith("image/") ? (
                <ImageIcon size={16} aria-hidden />
              ) : (
                <FileText size={16} aria-hidden />
              )}
              <span className={styles.name}>{f.name}</span>
              <span className={ui.hint}>{formatBytes(f.size)}</span>
              <button
                type="button"
                className={styles.remove}
                aria-label={`Remover ${f.name}`}
                onClick={() => sync(files.filter((_, j) => j !== i))}
              >
                <X size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <span className={ui.fieldError}>{error}</span>}
    </div>
  );
}
