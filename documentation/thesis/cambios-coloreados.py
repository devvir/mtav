#!/usr/bin/env python3
"""Genera una copia de las fuentes de la tesis con los cambios en color.

    ./cambios-coloreados.py <revisión-anterior> <revisión-nueva> <carpeta>

Compara las fuentes Markdown de las dos revisiones de git y escribe en
<carpeta> una copia de las fuentes nuevas donde cada cambio queda envuelto en
un estilo de carácter de color según su tipo, más una página de guía
(00-leyenda.md) y un reference.docx con esos estilos. Después:

    ./export-tesis.sh --cambios <carpeta> salida.docx

La justificación del texto no se marca (es un cambio de estilo, no de
contenido). Las ecuaciones las colorea numeracion.lua en modo `colorear`.

Tipos de cambio y estilo (color):
  CambioEnfasis      negritas o itálicas quitadas; el texto quedó igual
  CambioEcuacion     ecuaciones en display, numeradas (lo aplica el filtro)
  CambioRedaccion    texto reescrito o agregado
  CambioEstructura   encabezados nuevos y "Anexo" por "Apéndice"
  CambioCita         cita bibliográfica agregada
  CambioBibliografia la bibliografía como lista única
  CambioEliminado    texto quitado (tachado)
"""
import difflib
import re
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

FILES = [
    "resumen.md",
    "capitulo-1-introduccion.md",
    "capitulo-2-descripcion-funcional.md",
    "capitulo-3-el-sorteo.md",
    "capitulo-4-ingenieria.md",
    "capitulo-5-conclusiones.md",
    "bibliografia.md",
    "apendices.md",
]

COLORS = {
    "CambioEnfasis": "1F5FBF",
    "CambioEcuacion": "B00020",
    "CambioRedaccion": "2E7D32",
    "CambioEstructura": "C25E00",
    "CambioCita": "6A1B9A",
    "CambioBibliografia": "00796B",
    "CambioEliminado": "8A8A8A",
}

HERE = Path(__file__).resolve().parent
MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]

# Un token por palabra, conservando enteros los trozos que no se pueden partir
# (código, matemática, notas, enlaces, énfasis) y los espacios.
TOKEN = re.compile(
    r"`[^`\n]*`"
    r"|\$\$.*?\$\$"
    r"|\$[^$\n]+\$"
    r"|\[\^[^\]\n]+\]"
    r"|\[[^\]\n]*\]\([^)\n]*\)"
    r"|\*\*(?:[^*\n]|\*[^*\n]+\*)+?\*\*"
    r"|\*[^*\n]+\*"
    r"|\S+"
    r"|\s+"
)
PREFIX = re.compile(r"^(\s*(?:[-*+]|\d+\.|#{1,6}|>|\[\^[^\]]+\]:)\s+)")
ATTR = re.compile(r"^\{[#.].*\}$")
CITE = re.compile(r"\([A-ZÁÉÍÓÚ][^()]*\d{4}[a-z]?(?:, [^()]*)?\)")
SEPARATOR_ROW = re.compile(r"^\|?\s*:?-{3,}")


EMPH = re.compile(r"^(\*\*|\*)(.+)\1$", re.S)


def tokens(line):
    return TOKEN.findall(line)


def inner(tok):
    """Texto de un token de énfasis sin sus marcas; los demás, tal cual."""
    m = EMPH.match(tok)
    return m.group(2) if m else tok


def old_tokens(line):
    """(texto, énfasis) por token de la línea vieja: los grupos en negrita o
    itálica se parten en palabras, cada una marcada como enfatizada."""
    out = []
    for t in TOKEN.findall(line):
        m = EMPH.match(t)
        if m:
            out.extend((s, True) for s in TOKEN.findall(m.group(2)))
        else:
            out.append((t, False))
    return out


def new_tokens(line):
    return [(t, bool(EMPH.match(t))) for t in TOKEN.findall(line)]


def key(tok):
    """Clave de comparación: espacios equivalentes y énfasis ignorado."""
    return " " if tok.isspace() else inner(tok)


def plain(text):
    """Texto sin énfasis, comillas ni puntuación, en minúsculas: dos trozos
    con el mismo `plain` solo difieren en el énfasis."""
    text = re.sub(r"[*_\"“”«»]", "", text)
    text = re.sub(r"[—–\-,.:;()]", "", text)
    return " ".join(text.lower().split())


def span(text, style):
    text = text.strip()
    if not text:
        return ""
    return f'[{text}]{{custom-style="{style}"}}'


def clean_deleted(text):
    text = re.sub(r"\[\^[^\]]+\]", "", text)
    text = re.sub(r"\{#[^}]+\}", "", text)
    text = text.replace("~", "")
    return text.strip()


def coalesce(opcodes, blank):
    """Une los trozos cambiados que solo separan elementos en blanco (espacios
    entre palabras, líneas vacías entre párrafos) en un único reemplazo, para
    que el emparejamiento y la clasificación vean el cambio entero."""
    out = []
    for op in opcodes:
        if op[0] != "equal" and len(out) >= 2 and out[-1][0] == "equal" and blank(out[-1][1], out[-1][2]) and out[-2][0] != "equal":
            out.pop()
            prev = out.pop()
            out.append(("replace", prev[1], op[2], prev[3], op[4]))
        else:
            out.append(op)
    return out


def deleted(text):
    text = clean_deleted("".join(t for t, _ in old_tokens(text)))
    return span(f"~~{text}~~", "CambioEliminado") if text else ""


def no_wrap(tok):
    """Tokens que no pueden ir dentro de un span: separadores de tabla,
    atributos de encabezado y notas al pie."""
    return tok == "|" or ATTR.match(tok) or tok.startswith("[^")


# Una referencia suelta seguida de un span ("@sec-x [texto]{...}") sería para
# pandoc una cita con sufijo; la referencia se encierra en su propio span.
REF_BEFORE_SPAN = re.compile(r"(?<![\[\w])(@[\w-]+)(\s+\[)")


def protect_refs(line):
    return REF_BEFORE_SPAN.sub(r"[\1]{.ref}\2", line)


def wrap_tokens(toks, style):
    """Envuelve una secuencia de tokens en un span, partiendo donde haya
    tokens que no admiten span y dejando los espacios de los bordes fuera."""
    out, group = [], []

    def flush():
        if group:
            text = "".join(group)
            lead = text[: len(text) - len(text.lstrip())]
            trail = text[len(text.rstrip()):]
            out.append(lead + span(text, style) + trail)
            group.clear()

    for t in toks:
        if no_wrap(t):
            flush()
            out.append(t)
        else:
            group.append(t)
    flush()
    return "".join(out)


def is_heading(line):
    return line.lstrip().startswith("#")


def is_display_math(line):
    return line.lstrip().startswith("$$")


def category_of_change(old_text, new_text):
    if old_text and plain(old_text) == plain(new_text):
        return "CambioEnfasis", False
    if re.search(r"ap[ée]ndice", old_text, re.I) and re.search(r"anexo", new_text, re.I):
        return "CambioEstructura", False
    if CITE.search(new_text) and not CITE.search(old_text):
        return "CambioCita", True
    return "CambioRedaccion", True


SAME_STYLE = re.compile(r'\]\{custom-style="(\w+)"\}(\s+)\[((?:[^\[\]]|\[[^\]]*\])*?)\]\{custom-style="\1"\}')


def merge_spans(text):
    """Une spans del mismo estilo separados solo por espacios."""
    while True:
        new = SAME_STYLE.sub(r'\2\3]{custom-style="\1"}', text)
        if new == text:
            return text
        text = new


def color_pair(old, new):
    """Línea nueva con sus cambios respecto de la vieja en color."""
    if is_display_math(new):
        return new
    if is_heading(new) and not is_heading(old):
        m = PREFIX.match(new)
        prefix, rest = (m.group(1), new[m.end():]) if m else ("", new)
        return prefix + wrap_tokens(tokens(rest), "CambioEstructura")
    ot, nt = old_tokens(old), new_tokens(new)
    sm = difflib.SequenceMatcher(None, [key(t) for t, _ in ot], [key(t) for t, _ in nt], autojunk=False)
    out = []
    opcodes = coalesce(sm.get_opcodes(), lambda a, b: all(t.isspace() for t, _ in ot[a:b]))
    for op, i1, i2, j1, j2 in opcodes:
        old_text = "".join(t for t, _ in ot[i1:i2])
        new_text = "".join(t for t, _ in nt[j1:j2])
        if op == "equal":
            # Igual texto; si antes iba enfatizado y ahora no, es énfasis quitado.
            group = []
            for (o, oe), (n, ne) in zip(ot[i1:i2], nt[j1:j2]):
                if oe and not ne:
                    group.append(n)
                else:
                    out.append(wrap_tokens(group, "CambioEnfasis"))
                    group = []
                    out.append(n)
            out.append(wrap_tokens(group, "CambioEnfasis"))
        elif op == "delete":
            if plain(old_text):
                d = deleted(old_text)
                out.append(" " + d + " " if d else "")
        else:
            style, show_old = category_of_change(old_text if op == "replace" else "", new_text)
            if show_old and op == "replace" and plain(old_text):
                d = deleted(old_text)
                if d:
                    out.append(" " + d + " ")
            out.append(wrap_tokens([t for t, _ in nt[j1:j2]], style))
    return protect_refs(merge_spans(re.sub(r"  +", " ", "".join(out))))


def color_inserted(new):
    if is_display_math(new) or not new.strip():
        return new
    if SEPARATOR_ROW.match(new):
        return new
    m = PREFIX.match(new)
    prefix, rest = (m.group(1), new[m.end():]) if m else ("", new)
    style = "CambioEstructura" if is_heading(new) else "CambioRedaccion"
    return prefix + wrap_tokens(tokens(rest), style)


def deleted_line(old):
    if not old.strip() or SEPARATOR_ROW.match(old):
        return None
    if is_display_math(old):
        math = old.strip()
        if math.startswith("$$") and math.endswith("$$"):
            math = "$" + math[2:-2].strip() + "$"
        return span("~~Ecuación anterior:~~", "CambioEliminado") + " " + math
    m = PREFIX.match(old)
    rest = old[m.end():] if m else old
    if is_heading(old):
        rest = re.sub(r"\s*\{[#.][^}]*\}\s*$", "", rest)
    return deleted(rest) or None


def pair_hunk(old_lines, new_lines):
    """Empareja las líneas de un trozo reemplazado por parecido."""
    used = set()
    pairs = []
    for new in new_lines:
        best, best_ratio = None, 0.45
        if new.strip():
            nt = [key(t) for t, _ in old_tokens(new)]
            for i, old in enumerate(old_lines):
                if i in used or not old.strip():
                    continue
                r = difflib.SequenceMatcher(None, [key(t) for t, _ in old_tokens(old)], nt, autojunk=False).ratio()
                if r > best_ratio:
                    best, best_ratio = i, r
        if best is not None:
            used.add(best)
        pairs.append((best, new))
    leftovers = [i for i, old in enumerate(old_lines) if i not in used]
    return pairs, leftovers


def fenced(lines):
    """Marca qué líneas están dentro de bloques de código."""
    inside, flags = False, []
    for line in lines:
        if line.startswith("```"):
            inside = not inside
            flags.append(True)
        else:
            flags.append(inside)
    return flags


def color_file(old_text, new_text):
    old_lines, new_lines = old_text.split("\n"), new_text.split("\n")
    in_fence = fenced(new_lines)
    out = []
    sm = difflib.SequenceMatcher(None, old_lines, new_lines, autojunk=False)
    opcodes = coalesce(sm.get_opcodes(), lambda a, b: all(not l.strip() for l in old_lines[a:b]))
    for op, i1, i2, j1, j2 in opcodes:
        if op == "equal":
            out.extend(new_lines[j1:j2])
            continue
        if any(in_fence[j1:j2]):
            out.extend(new_lines[j1:j2])
            continue
        if op == "delete":
            for old in old_lines[i1:i2]:
                d = deleted_line(old)
                if d:
                    out.extend([d, ""])
            continue
        if op == "insert":
            out.extend(color_inserted(n) for n in new_lines[j1:j2])
            continue
        pairs, leftovers = pair_hunk(old_lines[i1:i2], new_lines[j1:j2])
        # Cada línea vieja sin pareja va tachada justo antes de la primera
        # línea nueva cuya pareja estaba después de ella.
        for idx, new in pairs:
            while leftovers and (idx is None or leftovers[0] < idx):
                if idx is None:
                    break
                d = deleted_line(old_lines[i1 + leftovers.pop(0)])
                if d:
                    out.extend([d, ""])
            out.append(color_pair(old_lines[i1 + idx], new) if idx is not None else color_inserted(new))
        for k in leftovers:
            d = deleted_line(old_lines[i1 + k])
            if d:
                out.extend([d, ""])
    return "\n".join(out)


def color_bibliography(old_text, new_text):
    """Los títulos temáticos quitados quedan tachados; las entradas que no
    cambiaron van en el color de la bibliografía; las modificadas muestran
    sus cambios."""
    old_entries = [l for l in old_text.split("\n") if l.startswith("- ")]
    out = []
    for line in new_text.split("\n"):
        if line.startswith("- "):
            if line in old_entries:
                out.append("- " + wrap_tokens(tokens(line[2:]), "CambioBibliografia"))
            else:
                best = max(old_entries, key=lambda o: difflib.SequenceMatcher(None, o, line).ratio(), default="")
                out.append(color_pair(best, line) if best else color_inserted(line))
        elif line.startswith("# "):
            out.append(line)
            for old in old_text.split("\n"):
                if old.startswith("## "):
                    out.extend(["", deleted_line(old)])
        else:
            out.append(line)
    return "\n".join(out)


LEYENDA = """```{{=openxml}}
<w:p><w:r><w:br w:type="page"/></w:r></w:p>
```

# Guía de colores de esta copia {{.unnumbered}}

Esta copia muestra en color los cambios de la revisión de {fecha} respecto de la versión anterior del borrador. La versión limpia es el documento "mtav-borrador". El texto justificado no se marca: es un cambio de formato que afecta a todo el documento por igual.

- [Negritas e itálicas quitadas: el texto quedó en redonda, o entre comillas cuando nombra un elemento de la interfaz.]{{custom-style="CambioEnfasis"}}
- [Ecuaciones: cada una sola en su línea, centrada y numerada por capítulo; el texto las cita por su número.]{{custom-style="CambioEcuacion"}}
- [Texto reescrito o agregado]{{custom-style="CambioRedaccion"}}, con el texto anterior [~~tachado en gris~~]{{custom-style="CambioEliminado"}}.
- [Estructura: encabezados nuevos (casos de uso, secciones de la pila tecnológica y de la arquitectura, requisitos) y "Anexo" en lugar de "Apéndice".]{{custom-style="CambioEstructura"}}
- [Citas bibliográficas agregadas en el texto.]{{custom-style="CambioCita"}}
- [Bibliografía: una sola lista alfabética; los títulos temáticos que la dividían aparecen tachados.]{{custom-style="CambioBibliografia"}}
"""


def git_show(rev, path):
    return subprocess.run(["git", "show", f"{rev}:documentation/thesis/{path}"], check=True, capture_output=True, text=True, cwd=HERE).stdout


def write_reference(dest):
    """reference.docx con los estilos de carácter de color agregados."""
    src = HERE / "assets" / "reference.docx"
    styles = ""
    for name, color in COLORS.items():
        styles += (
            f'<w:style w:type="character" w:customStyle="1" w:styleId="{name}">'
            f'<w:name w:val="{name}"/><w:basedOn w:val="DefaultParagraphFont"/>'
            f'<w:rPr><w:color w:val="{color}"/></w:rPr></w:style>'
        )
    styles += (
        '<w:style w:type="paragraph" w:customStyle="1" w:styleId="EcuacionCambio">'
        '<w:name w:val="EcuacionCambio"/><w:basedOn w:val="Ecuacion"/>'
        f'<w:rPr><w:color w:val="{COLORS["CambioEcuacion"]}"/></w:rPr></w:style>'
    )
    with zipfile.ZipFile(src) as zin, zipfile.ZipFile(dest, "w", zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            data = zin.read(item.filename)
            if item.filename == "word/styles.xml":
                data = data.decode("utf-8").replace("</w:styles>", styles + "</w:styles>").encode("utf-8")
            zout.writestr(item, data)


def main():
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    before, after, dest = sys.argv[1], sys.argv[2], Path(sys.argv[3])
    dest.mkdir(parents=True, exist_ok=True)
    ym = subprocess.run(["git", "log", "-1", "--format=%cd", "--date=format:%Y-%m", after], check=True, capture_output=True, text=True, cwd=HERE).stdout.strip()
    year, month = ym.split("-")
    date = f"{MESES[int(month) - 1]} de {year}"
    (dest / "00-leyenda.md").write_text(LEYENDA.format(fecha=date), encoding="utf-8")
    for name in FILES:
        old, new = git_show(before, name), git_show(after, name)
        colored = color_bibliography(old, new) if name == "bibliografia.md" else color_file(old, new)
        (dest / name).write_text(colored, encoding="utf-8")
    write_reference(dest / "reference.docx")
    print(f"✓ Fuentes con cambios en color en {dest}")


if __name__ == "__main__":
    main()
