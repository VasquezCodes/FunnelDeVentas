#!/usr/bin/env python3
"""Antes de `docker load`: el archivo tiene que traer solo la imagen <imagen>:<commit>.

Sin esto, quien tenga la clave de publicación podría mandar un archivo con otro nombre adentro
(postgres, traefik, odoo) y reemplazar esas imágenes en el VPS. Docker toma los nombres de
manifest.json, de index.json (anotaciones) y del formato viejo "repositories": se revisan los tres.

Uso: validar-imagen.py <imagen.tar> <commit> <imagen>   (sale con 0 si está bien y con 1 si no)
"""
import json
import sys
import tarfile

ANOTACIONES = ("io.containerd.image.name", "org.opencontainers.image.ref.name")


def nombres_en(ruta):
    with tarfile.open(ruta) as tar:
        miembros = {}
        for m in tar.getmembers():
            nombre = m.name.lstrip("./")
            if nombre in ("manifest.json", "index.json", "repositories"):
                if nombre in miembros:
                    raise ValueError(f"{nombre} aparece dos veces")
                miembros[nombre] = m

        def leer(nombre):
            return json.load(tar.extractfile(miembros[nombre])) if nombre in miembros else None

        nombres = []
        for entrada in leer("manifest.json") or []:
            nombres += entrada.get("RepoTags") or []
        for descriptor in (leer("index.json") or {}).get("manifests") or []:
            anotaciones = descriptor.get("annotations") or {}
            nombres += [anotaciones[a] for a in ANOTACIONES if a in anotaciones]
        for repo, etiquetas in (leer("repositories") or {}).items():
            nombres += [f"{repo}:{etiqueta}" for etiqueta in etiquetas]
        return nombres


def validar(ruta, commit, imagen):
    """Devuelve None si el archivo es válido, o el motivo del rechazo."""
    permitidos = {f"{imagen}:{commit}", f"docker.io/library/{imagen}:{commit}", commit}
    try:
        nombres = nombres_en(ruta)
    except (tarfile.TarError, ValueError, json.JSONDecodeError, AttributeError, TypeError) as error:
        return f"el archivo no es una imagen válida ({error})"
    if not nombres:
        return "el archivo no trae ninguna imagen con nombre"
    ajenos = sorted(set(nombres) - permitidos)
    if ajenos:
        return "el archivo trae imágenes que no son de esta publicación: " + ", ".join(ajenos)
    return None


if __name__ == "__main__":
    motivo = validar(sys.argv[1], sys.argv[2], sys.argv[3])
    if motivo:
        print(f"Imagen rechazada: {motivo}", file=sys.stderr)
        sys.exit(1)
