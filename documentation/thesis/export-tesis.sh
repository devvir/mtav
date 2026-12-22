#!/usr/bin/env bash
#
# Exporta la tesis (Markdown) a un único .docx para subir a Google Docs.
# El índice se genera solo (--toc). Uso:
#
#   ./export-tesis.sh              # genera ../export/mtav-borrador.docx
#   ./export-tesis.sh salida.docx  # genera el archivo indicado
#   ./export-tesis.sh --upload     # genera y sube a Google Drive (requiere
#                                  # rclone configurado; ver REMOTE/FOLDER abajo).
#                                  # La primera subida crea el Google Doc; las
#                                  # siguientes ACTUALIZAN el mismo doc (misma URL),
#                                  # que se llama DOC_NAME (ver abajo).
#   ./export-tesis.sh --cambios DIR salida.docx
#                                  # exporta la copia con los cambios en color que
#                                  # generó cambios-coloreados.py en DIR (fuentes,
#                                  # leyenda y reference.docx con los colores).
#
set -euo pipefail

# Destino en Google Drive para --upload (remote de rclone y carpeta).
REMOTE="gdrive"
FOLDER="MTAV-tesis"
# Nombre del Google Doc del borrador (el que tiene la URL compartida con el tutor).
# La subida lo actualiza en el lugar, cualquiera sea el nombre del .docx local.
DOC_NAME="MTAV en Línea"

# Ubicarse en la carpeta del script para que las rutas relativas funcionen
# sin importar desde dónde se lo invoque.
cd "$(dirname "$0")"

# Orden de los archivos en el documento final.
FILES=(
  resumen.md
  capitulo-1-introduccion.md
  capitulo-2-descripcion-funcional.md
  capitulo-3-el-sorteo.md
  capitulo-4-ingenieria.md
  capitulo-5-conclusiones.md
  bibliografia.md
  apendices.md
)

UPLOAD=0
CAMBIOS=""
while [ $# -gt 0 ]; do
  case "$1" in
    --upload) UPLOAD=1; shift ;;
    --cambios) CAMBIOS="$2"; shift 2 ;;
    *) break ;;
  esac
done

OUT="${1:-../export/mtav-borrador.docx}"

# Copia con los cambios en color: mismas fuentes tomadas de la carpeta generada,
# con la leyenda adelante, su reference.docx y el filtro en modo colorear.
REFERENCE=assets/reference.docx
METADATA=()
if [ -n "$CAMBIOS" ]; then
  CAMBIOS="$(realpath "$CAMBIOS")"
  FILES=("$CAMBIOS/00-leyenda.md" "${FILES[@]/#/$CAMBIOS/}")
  REFERENCE="$CAMBIOS/reference.docx"
  METADATA=(-M colorear=true)
fi

mkdir -p "$(dirname "$OUT")"

# 1) Cuerpo: Markdown -> docx (con índice). assets/reference.docx define los
#    estilos del cuerpo y el salto de página antes del índice (TOCHeading).
#    numeracion.lua numera capítulos, secciones y subsecciones y resuelve las
#    referencias (@sec-...).
BODY="$(mktemp --suffix=.docx)"
pandoc "${FILES[@]}" --toc --toc-depth=2 --reference-doc="$REFERENCE" \
  --lua-filter=assets/numeracion.lua "${METADATA[@]}" -o "$BODY"

# 2) Carátula: se antepone assets/caratula.docx (portada mantenida a mano; se
#    edita directamente en LibreOffice/Word cuando haga falta). El índice de
#    pandoc queda naturalmente después: carátula -> índice -> cuerpo.
#    Requiere: pip install docxcompose python-docx
if ! python3 -c "import docxcompose, docx" 2>/dev/null; then
  echo "✗ Falta la dependencia para fusionar la carátula." >&2
  echo "  Instalar con:  python3 -m pip install docxcompose python-docx" >&2
  rm -f "$BODY"; exit 1
fi
python3 - "$BODY" "$OUT" <<'PY'
import sys
from docx import Document
from docxcompose.composer import Composer
from docx.oxml.ns import qn

body_path, out_path = sys.argv[1], sys.argv[2]
master = Document("assets/caratula.docx")
body_el = master.element.body

# Fusionar el cuerpo (pandoc) después de la carátula.
Composer(master).append(Document(body_path))

# UNA SOLA SECCIÓN, margen uniforme. La carátula va centrada, así que no depende
# del margen y se ve igual; el cuerpo conserva su ancho revisado (1"). Mantener
# dos secciones con márgenes distintos generaba un salto de sección a nivel de
# párrafo que Word respeta pero Google Docs interpreta MAL al importar (márgenes
# torcidos). Con una sola sección no hay nada que Google Docs pueda romper.
# 1) Borrar cualquier sectPr a nivel de párrafo (los saltos de sección internos).
for p in body_el.findall(qn('w:p')):
    pPr = p.find(qn('w:pPr'))
    if pPr is not None:
        s = pPr.find(qn('w:sectPr'))
        if s is not None:
            pPr.remove(s)
# 2) Sección única final: márgenes 1" (1440 twips) simétricos.
pgMar = body_el.find(qn('w:sectPr')).find(qn('w:pgMar'))
for side in ('top', 'right', 'bottom', 'left'):
    pgMar.set(qn('w:' + side), '1440')

# 3) Saltos de página: el índice queda solo en su hoja (salto antes del "Resumen")
#    y cada anexo arranca en hoja nueva (salto antes de cada "Anexo X").
#    Se usa page-break-before sobre el propio encabezado (no párrafos vacíos), así
#    no quedan líneas en blanco sueltas. Se filtra por estilo de encabezado para
#    no confundir con los "#" que aparecen dentro de bloques de código.
for p in master.paragraphs:
    style = p.style.name if p.style is not None else ""
    t = p.text.strip()
    if style.startswith("Heading") and (t == "Resumen" or t.startswith("Anexo")):
        p.paragraph_format.page_break_before = True

# 4) Ancho de las tablas: pandoc reparte las columnas sobre 5,5" (7920 twips),
#    un ancho fijo suyo, y Google Docs toma ese reparto al pie de la letra (Word
#    estira la tabla al 100 %, Google Docs no). Se reescalan las columnas de cada
#    tabla con ancho relativo al ancho real del texto: 8,5" − 2 × 1" = 6,5".
TEXT_WIDTH = 12240 - 2 * 1440
for tbl in body_el.iter(qn("w:tbl")):
    tblW = tbl.find(qn("w:tblPr") + "/" + qn("w:tblW"))
    if tblW is None or tblW.get(qn("w:type")) != "pct":
        continue
    cols = tbl.findall(qn("w:tblGrid") + "/" + qn("w:gridCol"))
    total = sum(int(c.get(qn("w:w"))) for c in cols)
    if not total:
        continue
    for c in cols:
        c.set(qn("w:w"), str(round(int(c.get(qn("w:w"))) * TEXT_WIDTH / total)))
    for tcW in tbl.iter(qn("w:tcW")):
        if tcW.get(qn("w:type")) == "dxa":
            tcW.set(qn("w:w"), str(round(int(tcW.get(qn("w:w"))) * TEXT_WIDTH / total)))

# 5) Una línea en blanco después de cada tabla a la que sigue texto corriente
#    (pandoc no deja aire entre la tabla y el párrafo siguiente).
from docx.oxml import OxmlElement
style_ids = {s.style_id: s.name for s in master.styles}
children = list(body_el)
for i, el in enumerate(children):
    if el.tag != qn("w:tbl") or i + 1 >= len(children):
        continue
    after = children[i + 1]
    if after.tag != qn("w:p"):
        continue
    pStyle = after.find(qn("w:pPr") + "/" + qn("w:pStyle"))
    if pStyle is not None and style_ids.get(pStyle.get(qn("w:val")), "").startswith("Heading"):
        continue
    el.addnext(OxmlElement("w:p"))

# 6) El cuerpo va justificado (estilos de assets/reference.docx); dentro de las
#    celdas de tabla el texto vuelve a alinearse a la izquierda, porque
#    justificar columnas angostas abre huecos entre palabras.
from docx.enum.text import WD_ALIGN_PARAGRAPH
for tbl in master.tables:
    for row in tbl.rows:
        for cell in row.cells:
            for p in cell.paragraphs:
                p.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT

# 7) La bibliografía queda alineada a la izquierda: justificar entradas con
#    direcciones web largas abre huecos enormes entre palabras.
in_bib = False
for p in master.paragraphs:
    style = p.style.name if p.style is not None else ""
    if style.startswith("Heading 1") or style == "Heading1":
        in_bib = p.text.strip() == "Bibliografía"
        continue
    if in_bib:
        p.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT

master.save(out_path)
PY
rm -f "$BODY"

echo "✓ Exportado: $OUT"

# Recordatorio: las notas de borrador [NOTA: ...] no deben sobrevivir a la
# versión final. Avisar si quedan.
# (grep -c sale con 1 cuando no queda ninguna: no es un error)
NOTAS=$({ grep -c "\[NOTA:" "${FILES[@]}" || true; } | awk -F: '{s+=$2} END {print s}')
if [ "${NOTAS:-0}" -gt 0 ]; then
  echo "⚠  Quedan $NOTAS nota(s) de borrador [NOTA: ...] en el documento."
  echo "   (para la entrega final deben ser 0: grep -rn '\\[NOTA:' *.md)"
fi

# Subida a Google Drive: convierte el .docx a Google Doc. Si el doc ya existe
# en la carpeta (misma base de nombre), se ACTUALIZA en el lugar: mismo ID,
# misma URL, se conserva lo compartido. No crea archivos nuevos por versión.
if [ "$UPLOAD" = "1" ]; then
  if ! command -v rclone >/dev/null; then
    echo "✗ rclone no está instalado. Instalar y configurar: rclone config (remote: $REMOTE)" >&2
    exit 1
  fi
  # La copia con cambios en color se sube con el nombre de su archivo; el
  # borrador, con el nombre del Doc (misma URL en cada subida).
  if [ -n "$CAMBIOS" ]; then NAME="$(basename "${OUT%.docx}")"; else NAME="$DOC_NAME"; fi
  rclone copyto --drive-import-formats docx "$OUT" "$REMOTE:$FOLDER/$NAME.docx"
  echo "✓ Subido a Google Drive: $FOLDER/$NAME (como Google Doc)"
fi
