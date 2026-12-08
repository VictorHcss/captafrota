"""Comandos administrativos.

Uso:
    python -m app.cli bootstrap --org-name "Rede Exemplo" --org-slug rede-exemplo \
        --admin-email admin@exemplo.com --admin-name "Administrador"

Cria um cliente (organização + administrador + funil comercial padrão).
A senha do administrador é lida do terminal (ou de CF_BOOTSTRAP_PASSWORD).
"""

import argparse
import getpass
import os
import sys

from app.core.database import SessionLocal
from app.services.errors import DomainError
from app.services.organization import provision_organization


def bootstrap(args: argparse.Namespace) -> int:
    password = os.environ.get("CF_BOOTSTRAP_PASSWORD") or getpass.getpass("Senha do admin: ")
    with SessionLocal() as db:
        try:
            org, _ = provision_organization(
                db,
                name=args.org_name,
                slug=args.org_slug,
                admin_email=args.admin_email,
                admin_name=args.admin_name,
                admin_password=password,
            )
        except DomainError as exc:
            print(exc.message, file=sys.stderr)
            return 1
        print(f"Organização '{org.name}' criada com administrador e funil padrão.")
    return 0


def seed_demo_cmd(args: argparse.Namespace) -> int:
    from app.integrations.storage import get_storage
    from app.services.demo import seed_demo

    password = os.environ.get("CF_DEMO_PASSWORD") or getpass.getpass(
        "Senha para todos os usuários de demonstração: "
    )
    if len(password) < 8:
        print("A senha precisa ter pelo menos 8 caracteres.", file=sys.stderr)
        return 1
    with SessionLocal() as db:
        try:
            s = seed_demo(
                db, password=password, reset=args.reset, storage=get_storage(), leads=args.leads
            )
        except DomainError as exc:
            print(exc.message, file=sys.stderr)
            return 1
    print("Organização de demonstração criada (dados fictícios).")
    print(f"  Postos: {s.stations} · Usuários: {s.users} · Empresas: {s.companies}")
    print(f"  Captações: {s.leads} · Documentos de captações: {s.documents}")
    print(f"  Versões de documentos de empresas: {s.company_documents}")
    for stage, count in s.deals_by_stage.items():
        print(f"    {stage}: {count}")
    print(f"  Login do administrador: {s.admin_email}")
    print("  Demais usuários: veja a tela Usuários (mesma senha para todos).")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    sub = parser.add_subparsers(dest="command", required=True)

    p = sub.add_parser("bootstrap", help="Cria um cliente: organização, admin e funil padrão")
    p.add_argument("--org-name", required=True)
    p.add_argument("--org-slug", required=True)
    p.add_argument("--admin-email", required=True)
    p.add_argument("--admin-name", required=True)
    p.set_defaults(func=bootstrap)

    d = sub.add_parser(
        "seed-demo", help="Cria a organização 'Rede Demo' com dados fictícios para apresentação"
    )
    d.add_argument("--reset", action="store_true", help="Apaga e recria a demonstração")
    d.add_argument("--leads", type=int, default=240, help="Quantidade de captações (padrão 240)")
    d.set_defaults(func=seed_demo_cmd)

    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
