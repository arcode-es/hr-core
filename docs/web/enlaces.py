"""Hook de MkDocs: cada idioma es un sitio aparte, así que los enlaces que salen de su carpeta se reescriben:
- al otro idioma (../en/x.md, ../es/x.md) → su página en la web;
- a los manuales en PDF (../manuales/x.pdf) → descarga desde GitHub;
- a la raíz del repositorio (../../CONTRIBUTING.md, ../../.env.example…) → el archivo en GitHub."""
import re

REPO = "https://github.com/arcode-es/hr-core"
WEB = "/hr-core"


def _pagina(lang, path):
    path = re.sub(r"(^|/)README\.md$", r"\1", path)
    return f"{WEB}/{lang}/" + re.sub(r"\.md$", "/", path)


def on_page_markdown(markdown, page, config, files):
    markdown = re.sub(r"\]\(\.\./(es|en)/([\w\-/]+\.md)(#[\w\-]+)?\)",
                      lambda m: f"]({_pagina(m.group(1), m.group(2))}{m.group(3) or ''})", markdown)
    markdown = re.sub(r"\]\(\.\./manuales/([\w\-]+\.pdf)\)", rf"]({REPO}/raw/main/docs/manuales/\1)", markdown)
    markdown = re.sub(r"\]\(\.\./\.\./([\w.\-/]+)\)", rf"]({REPO}/blob/main/\1)", markdown)
    return markdown
