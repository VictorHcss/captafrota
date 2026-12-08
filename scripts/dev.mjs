#!/usr/bin/env node
/**
 * Sobe o CaptaFrota inteiro para desenvolvimento, com um comando só:
 *
 *   npm run dev        (na pasta raiz do projeto)
 *
 * 1. Banco (Docker) — espera ficar pronto.
 * 2. Migrações do banco (alembic upgrade head).
 * 3. Backend (http://localhost:8000) e frontend (http://localhost:3000) juntos, com os logs
 *    dos dois no mesmo terminal, marcados com [api] e [web].
 *
 * Ctrl+C desliga backend e frontend. O banco continua no Docker (desligue com
 * `docker compose stop db`, se quiser).
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { connect } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const backend = join(root, "backend");
const frontend = join(root, "frontend");
const isWin = process.platform === "win32";
const python = join(backend, ".venv", isWin ? "Scripts/python.exe" : "bin/python");
// Portas configuráveis (ex.: $env:BACKEND_PORT = "8001"), como no docker-compose.yml.
const apiPort = Number(process.env.BACKEND_PORT ?? 8000);
const webPort = Number(process.env.FRONTEND_PORT ?? 3000);

const color = { api: "\x1b[36m", web: "\x1b[35m", dev: "\x1b[33m", reset: "\x1b[0m" };
const say = (msg) => console.log(`${color.dev}[dev]${color.reset} ${msg}`);
const fail = (msg) => {
  console.error(`\n${color.dev}[dev]${color.reset} ${msg}\n`);
  process.exit(1);
};

// ---------- Pré-requisitos (instalação feita uma vez, ver README) ----------
if (!existsSync(python)) {
  fail(
    "Backend não instalado (falta backend/.venv). Siga o README, seção 'Rodando localmente', passo 2.",
  );
}
if (!existsSync(join(frontend, "node_modules"))) {
  say("Instalando dependências do frontend (só na primeira vez)…");
  const r = spawnSync("npm", ["install"], { cwd: frontend, stdio: "inherit", shell: isWin });
  if (r.status !== 0) fail("npm install falhou.");
}

// ---------- Portas livres? ----------
const inUse = (port) =>
  new Promise((done) => {
    const sock = connect({ port, host: "127.0.0.1" });
    sock.once("connect", () => (sock.destroy(), done(true)));
    sock.once("error", () => done(false));
  });
for (const [name, port] of [
  ["backend", apiPort],
  ["frontend", webPort],
]) {
  if (await inUse(port)) {
    fail(
      `A porta ${port} (${name}) já está em uso: provavelmente o ${name} já está rodando em ` +
        "outro terminal. Feche-o (Ctrl+C) e rode de novo.",
    );
  }
}

// ---------- 1. Banco ----------
say("Subindo o banco (Docker)…");
const db = spawnSync("docker", ["compose", "up", "-d", "--wait", "db"], {
  cwd: root,
  stdio: "inherit",
});
if (db.status !== 0) {
  fail("Não consegui subir o banco. O Docker Desktop está aberto?");
}

// ---------- 2. Migrações ----------
say("Atualizando a estrutura do banco (migrações)…");
const mig = spawnSync(python, ["-m", "alembic", "upgrade", "head"], {
  cwd: backend,
  stdio: "inherit",
});
if (mig.status !== 0) fail("As migrações falharam (veja o erro acima).");

// ---------- 3. Backend + frontend ----------
const children = [];

function run(name, cmd, args, cwd, env = {}) {
  const child = spawn(cmd, args, {
    cwd,
    shell: isWin && cmd === "npm",
    env: { ...process.env, FORCE_COLOR: "1", ...env },
  });
  const prefix = `${color[name]}[${name}]${color.reset} `;
  const pipe = (stream, out) => {
    let buf = "";
    stream.on("data", (chunk) => {
      buf += chunk;
      const lines = buf.split(/\r?\n/);
      buf = lines.pop();
      for (const line of lines) out.write(prefix + line + "\n");
    });
  };
  pipe(child.stdout, process.stdout);
  pipe(child.stderr, process.stderr);
  child.on("exit", (code) => {
    if (!stopping) {
      say(`${name} parou (código ${code}). Desligando o restante…`);
      stop(code ?? 1);
    }
  });
  children.push(child);
}

let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode !== null) continue;
    // No Windows o npm abre processos filhos: é preciso encerrar a árvore inteira.
    if (isWin) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    else child.kill("SIGTERM");
  }
  process.exit(code);
}
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));

run("api", python, ["-m", "uvicorn", "app.main:app", "--reload", "--port", String(apiPort)], backend);
run("web", "npm", ["run", "dev", "--", "--port", String(webPort)], frontend, {
  API_URL: `http://localhost:${apiPort}`,
});

say(
  `Pronto! Abra http://localhost:${webPort}  (API em http://localhost:${apiPort}/docs). ` +
    "Ctrl+C para parar.",
);
