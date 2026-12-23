# Thesis — agent orientation (start here)

> The single agent-facing doc for the MTAV thesis. It says where things are, how we write, and
> the rules. It deliberately does **not** repeat thesis content (that lives in the thesis) or the
> working rules in detail (those live in memory). English; the thesis itself is Spanish.

## The one-paragraph situation

MTAV is Diego Barreiro's degree thesis (Ingeniería en Computación, FING-Udelar; tutor Héctor
Cancela). MTAV en línea is a web/mobile platform that lets housing cooperatives run their own
unit-assignment lottery, replacing the original desktop MTAV (built by a FING team; used in real
projects). Original contributions: the platform, and a **binary-search replacement for Phase 1** of
the two-phase optimization (equivalent to the original, but not derailed by degenerate cases).

## Where everything lives (authoritative sources)

The thesis itself is the source of truth for system description — don't re-document it here. There
is no maintained index file: the table of contents is generated at export time (`pandoc --toc`).
Structure:

| File | Content |
|---|---|
| `documentation/thesis/resumen.md` | YAML metadata (title/author) + Resumen (abstract). First file in the merge. |
| Export | `documentation/thesis/export-tesis.sh` (`--upload` updates the Google Doc in place). Each chapter file begins with an openxml page break. |
| `documentation/thesis/capitulo-1-introduccion.md` | Capítulo 1 — Introducción y contexto. |
| `documentation/thesis/capitulo-2-descripcion-funcional.md` | Capítulo 2 — Descripción funcional. |
| `documentation/thesis/capitulo-3-el-sorteo.md` | Capítulo 3 — El sorteo. |
| `documentation/thesis/capitulo-4-ingenieria.md` | Capítulo 4 — Ingeniería del sistema. |
| `documentation/thesis/capitulo-5-conclusiones.md` | Capítulo 5 — Conclusiones y trabajo futuro. |
| `documentation/thesis/bibliografia.md` | Bibliografía: one alphabetical APA list, no thematic groups; every entry is cited author-year somewhere in the text. |
| `documentation/thesis/apendices.md` | Anexos A–I (data model, authorization, GLPK models and audit record, plan format, tests, AI usage, analysis, guides, developer tooling). |
| `documentation/thesis/referencias/antecedentes-y-bibliografia.md` | Distilled Fierro facts + citation list → feeds §2 and Appendix L. |
| `app/Services/Lottery/`, `app/Models/`, migrations, `docker/` | Code = source of truth for any factual claim about the app. |
| `scripts/benchmark_analysis/`, `storage/benchmarks/` | Real benchmark data for §3.6 and Appendix C.3. |

Memory (`~/.claude/.../memory/`) holds the verified facts and working rules: `project_thesis`
(structure, verified data model / feature surface / lottery algorithm, known gaps),
`feedback_thesis_rules`, `feedback_working_method`, `feedback_draft_notes`.

## Format & export

Write in Markdown. Export to `.docx` via **pandoc** (installed) for the tutor / Google Docs. Keep
the `{=openxml}` page-break blocks before each chapter.

**Typography (the format Bedelía expects; EVA's guide and the FING LaTeX template, `book` + `apacite`).**
Body text is justified (paragraph styles in `assets/reference.docx`; table cells and the
bibliography are set back to left in the export script). The merge keeps `assets/caratula.docx`'s
definition of any style both files define (Normal, Body Text, Heading 4…): a style change for
the body must be made in caratula.docx too, or it silently does nothing. No bold in running text; a paragraph or
list item that opens with a label is written `Etiqueta: texto…` in plain type. Italics only for
loanwords (*frontend*, *solver*, *staging*…), never for emphasis; UI labels and quoted rules go
in quotes. Use cases in Anexo G are level-4 headings (`#### CU-1: …`). "Anexo", not "Apéndice";
the export script's page breaks look for that word.

**Equations.** Symbols in prose stay inline (`$S^\ast$`). Any relation with an operator is a
displayed equation, alone in its paragraph, with an optional label after it:
`$$\min\ z$$ {#eq-fase1-objetivo}`. `numeracion.lua` numbers them per chapter at the right
margin ("(3.4)", paragraph style `Ecuacion` = centre tab + right tab) and resolves
`la ecuación @eq-fase1-objetivo` → "la ecuación (3.4)"; a label in an unnumbered part (anexos)
stops the export. Don't put `\text{…}` inside equations: Google Docs renders it in italics (it
also italicizes `\min`; accepted). Explanations of an equation go in the prose around it.

**Copy with the changes in color.** When the tutor gets a revision, he also gets a second Doc
where every change is colored by kind (emphasis removed, equations, rewritten text with the old
text struck through, new headings/"Anexo", added citations, bibliography), with a legend page
after the TOC; justification is not marked. `documentation/thesis/cambios-coloreados.py
<rev-before> <rev-after> <dir>` diffs the sources between two git revisions and writes colored
sources, the legend and a `reference.docx` with the color styles into `<dir>`;
`./export-tesis.sh --cambios <dir> "<name>.docx"` exports them (`numeracion.lua` colors the
equations in that mode) and `--upload` creates a Doc named after the file. The clean Doc at the
original URL is never replaced by the colored one.

**Hierarchy and numbering.** Capítulo (`#`), sección (`##`), subsección (`###`). Headings carry no
number: `assets/numeracion.lua` numbers them ("Capítulo 3 — …", "3.5", "3.5.2"). Every heading
that is referenced has an id (`{#cap-sorteo}`, `{#sec-busqueda-binaria}`), and the text refers to it
by id: `la Sección @sec-resultados`, `(§@sec-bb-monotonia)`; the filter writes the number and fails
on an unknown id. Resumen, Bibliografía and Anexos are `{.unnumbered}`. Anexo letters (A, A.1)
are written by hand.

## Rules (full detail in memory `feedback_thesis_rules`)

- **Never invent facts.** For anything the code can answer, read the code — don't ask first. Ask
  only for what code can't tell you (rationale, history, intent).
- **Haiku-era docs are unreliable** on code specifics; verify before using. The in-app manuals
  (`resources/js/pages/Documentation/*`) are ~80–90% hallucinated — not a source.
- **`[NOTA: ...]` convention** for draft notes (Spanish, greppable); zero must survive to the final
  (`grep -rn "\[NOTA:" documentation/thesis/*.md`). Working-doc header blocks are also stripped for export.
- **Revision marks for the tutor.** During a review round, every change made in answer to a
  comment was marked in the sources (`[texto]{.nuevo}`, `{.cambio}`, `{.quitado}`, `::: nuevo`
  blocks, `[#22: motivo]{.rev}` notes) and listed in a `cambios.md` that opened the draft; a Lua
  filter colored them. The last round closed with the tutor's approval, the marks were baked into
  the text and that machinery was removed (git history before December 2026 has it). A new round
  would bring it back.
- Language Diego can defend to the tribunal; describe what *is* (no "I was wrong" residue); no
  meta-commentary about a section; skip trivially-expected implementation minutiae.

## Working method (memory `feedback_working_method`)

Section by section, Diego reviews before moving on. **Flag any edit to already-reviewed text** so it
gets a second pass. Scaffold/write ahead when it prevents duplication.

## What the thesis must demonstrate (degree-level CS engineering)

Make these connections explicit where relevant: software engineering & design patterns (Observer,
Policy, Strategy/plug-and-play solvers, global scopes); databases (schema design, scoping,
migrations); algorithms & optimization (LP formulation, two-phase max-min, the binary-search
contribution); web/distributed systems (Inertia full-stack, real-time WebSockets, queues, Docker);
security (policy authz, project isolation, invitation-only); HCI (accessibility-first, WCAG-AA as
reference, mobile-first); DevOps (containerization, quality gates).

## Current status (2026-11-20)

The thesis was updated to the rewritten app (React/Mantine, open sign-up, per-project roles,
forum, chat, Assistant, AWS delivery): chapters 1–5 and appendices A–I follow the code as of
2026-11-20; the three Mermaid diagrams were regenerated (`mmdc` from a local npm install, using
the system Chrome). Chapter 3's formulation did not change; its benchmarks and appendix C.3 were re-measured on the
current code (November 2026: the four scenarios and the original method, two or three series at a
time on the same machine; `thesis_figures.py --tables` prints the tables).
The solver's real tie-break and unbalanced-type limits are stated as facts (§3.2, §3.6) with the
fix in the future work. No `[NOTA]` remains. A final proofreading round (2026-11-21, four
independent reviewers: form, correctness against the code, completeness, apparatus) fixed what
the code contradicted, de-duplicated the chapters (each fact in full in one place, pointers
elsewhere), unified terminology and typography, and regenerated Appendix C.2's sample from a
real run. Rule: the body describes the current app only — no history, no transient state, AI
only in Appendix F (memory `thesis-describes-current-state`).

Conventions fixed in that round (keep them): cross-references "la Sección @sec-x" in prose and
"(§@sec-x)" in parentheses, never "Subsección"; "tipo de vivienda"; the preference value is
"rango" (Chapter 3 defines it); "corridas" for benchmark repetitions, "ejecución" for a lottery
run; "subsorteo"; "el motor" (`LotteryOrchestrator`), never "orquestador"; "remanentes";
"participante sin familia" for the role whose UI name is "Invitado"; *staging* in italics for
pre-production, "entorno de pruebas" only for automated tests; "pruebas", never "testing";
English loanwords in italics; unspaced, always-closed rayas; thousands "10 000".
