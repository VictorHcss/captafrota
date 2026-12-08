import { describe, expect, it } from "vitest";
import { formatBytes, validateFiles } from "./leads";

const MB = 1024 * 1024;
const pdf = (name: string, size = 1000) => ({ name, size, type: "application/pdf" });

describe("validateFiles", () => {
  it("aceita PDFs e imagens dentro dos limites", () => {
    expect(validateFiles([pdf("a.pdf"), { name: "b.jpg", size: 2 * MB, type: "image/jpeg" }])).toBe(
      null,
    );
  });

  it("recusa arquivo grande demais", () => {
    expect(validateFiles([pdf("grande.pdf", 11 * MB)])).toMatch(/passa de 10 MB/);
  });

  it("recusa tipo não aceito", () => {
    expect(validateFiles([{ name: "x.exe", size: 10, type: "application/x-msdownload" }])).toMatch(
      /não é PDF/,
    );
  });

  it("recusa vazio, excesso de arquivos e soma acima do limite", () => {
    expect(validateFiles([pdf("v.pdf", 0)])).toMatch(/vazio/);
    expect(validateFiles(Array.from({ length: 6 }, (_, i) => pdf(`${i}.pdf`)))).toMatch(
      /no máximo 5/,
    );
    expect(validateFiles([pdf("1.pdf", 9 * MB), pdf("2.pdf", 9 * MB), pdf("3.pdf", 9 * MB), pdf("4.pdf", 9 * MB)])).toMatch(
      /somam mais/,
    );
  });

  it("aceita tipo vazio (alguns celulares não informam) — o backend confere o conteúdo", () => {
    expect(validateFiles([{ name: "foto", size: 100, type: "" }])).toBe(null);
  });
});

describe("formatBytes", () => {
  it("formata em B, KB e MB", () => {
    expect(formatBytes(500)).toBe("500 B");
    expect(formatBytes(2048)).toBe("2 KB");
    expect(formatBytes(1.5 * MB)).toBe("1,5 MB");
  });
});
