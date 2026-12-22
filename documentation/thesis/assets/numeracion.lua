-- Numeración de capítulos, secciones, subsecciones y ecuaciones, y
-- referencias cruzadas.
--
-- Los encabezados se escriben sin número; este filtro los numera en orden:
--   # Título {#cap-x}     -> "Capítulo 1 — Título"
--   ## Título {#sec-y}    -> "1.2 Título"
--   ### Título {#sec-z}   -> "1.2.3 Título"
-- Un encabezado de nivel 1 marcado {.unnumbered} (Resumen, Bibliografía,
-- Anexos) apaga la numeración hasta el siguiente nivel 1: los anexos llevan
-- su letra escrita a mano (A, A.1, ...).
--
-- Las ecuaciones se escriben como párrafos de matemática en display, con una
-- etiqueta opcional a continuación:
--   $$ ... $$ {#eq-nombre}
-- Cada una va sola en su línea, centrada, con su número (capítulo.n) al
-- margen derecho: estilo de párrafo "Ecuacion" de assets/reference.docx, con
-- un tabulador centrado y uno derecho. Dentro de un capítulo sin numerar
-- (los anexos) la ecuación queda sin número.
--
-- Las referencias se escriben con el identificador del encabezado o de la
-- ecuación:
--   "véase la Sección @sec-y"  -> "véase la Sección 1.2"
--   "(§@sec-z)"                -> "(§1.2.3)"
--   "la ecuación @eq-nombre"   -> "la ecuación (3.4)"
-- Así la numeración nunca queda desfasada del texto. Una referencia a un
-- identificador inexistente corta la exportación.

local numbers = {}
-- Con `-M colorear=true` (copia con los cambios en color) las ecuaciones
-- salen en el estilo "EcuacionCambio" y su número en "CambioEcuacion".
local colorear = false

local function label(header, counters)
  if header.level == 1 then
    return tostring(counters[1])
  end
  return table.concat(counters, '.', 1, header.level)
end

-- Un párrafo que es solo una ecuación en display, con etiqueta opcional.
local function equation_of(para)
  local c = para.content
  if #c == 0 or c[1].t ~= 'Math' or c[1].mathtype ~= 'DisplayMath' then
    return nil
  end
  if #c == 1 then return c[1], nil end
  local last = c[#c]
  if last.t == 'Str' and (#c == 2 or (#c == 3 and c[2].t == 'Space')) then
    local id = last.text:match('^{#(eq%-[%w%-]+)}$')
    if id then return c[1], id end
  end
  return nil
end

local function number_document(doc)
  local counters = { 0, 0, 0 }
  local numbering = false
  local equations = 0
  local tab = pandoc.RawInline('openxml', '<w:r><w:tab/></w:r>')
  return doc:walk({
    Header = function(h)
      if h.level == 1 then
        numbering = not h.classes:includes('unnumbered')
        equations = 0
      end
      if not numbering or h.level > 3 then
        return nil
      end
      counters[h.level] = counters[h.level] + 1
      for l = h.level + 1, 3 do counters[l] = 0 end
      local n = label(h, counters)
      if h.identifier ~= '' then numbers[h.identifier] = n end
      local prefix = h.level == 1 and ('Capítulo ' .. n .. ' — ') or (n .. ' ')
      h.content:insert(1, pandoc.Str(prefix))
      return h
    end,
    Para = function(p)
      local math, id = equation_of(p)
      if math == nil then return nil end
      -- En línea dentro del párrafo "Ecuacion": los tabuladores la centran y
      -- llevan el número al margen; como bloque aparte Word y Google Docs la
      -- sacarían del párrafo.
      math = pandoc.Math('InlineMath', math.text)
      local content = { tab, math }
      if numbering then
        equations = equations + 1
        local n = counters[1] .. '.' .. equations
        if id then numbers[id] = '(' .. n .. ')' end
        content[#content + 1] = tab
        local number = pandoc.Str('(' .. n .. ')')
        if colorear then
          number = pandoc.Span({ number }, pandoc.Attr('', {}, { ['custom-style'] = 'CambioEcuacion' }))
        end
        content[#content + 1] = number
      elseif id then
        error('ecuación etiquetada en un capítulo sin numerar: ' .. id)
      end
      return pandoc.Div({ pandoc.Para(content) },
        pandoc.Attr('', {}, { ['custom-style'] = colorear and 'EcuacionCambio' or 'Ecuacion' }))
    end,
  })
end

local function resolve(cite)
  if #cite.citations ~= 1 then return nil end
  local id = cite.citations[1].id
  if not (id:match('^sec%-') or id:match('^cap%-') or id:match('^eq%-')) then
    return nil
  end
  local n = numbers[id]
  if n == nil then
    error('referencia a un encabezado o ecuación inexistente: @' .. id)
  end
  return pandoc.Str(n)
end

function Pandoc(doc)
  colorear = doc.meta.colorear ~= nil
  doc = number_document(doc)
  return doc:walk({ Cite = resolve })
end
