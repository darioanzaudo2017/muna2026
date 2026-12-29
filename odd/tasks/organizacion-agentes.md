# Feature: Organización de actividades de agentes MUNA

Rama `feat/organizacion-agentes` (desde `main`). Backlog personal por agente: tablero por
estados configurables, Gantt con dependencias, calendario ajustable por agente, campos
personalizados con checklist, adjuntos en bucket privado `agentes`.

## Specs

S1 — Agente = usuario técnico existente. «es un tecnico» / «Usuario existente con rol
técnico municipal». No hay tabla de agentes: la actividad se asigna con `id_usuario`
(auth uid) y se lista contra `profiles` (rol `tecnico_municipal`).

S2 — Campos básicos de la actividad. «si tiene esos campos como basicos». Campos:
título, descripción, estado, prioridad, fechas de inicio y fin, responsable, municipio,
tipo (relevamiento / visita / informe / …).

S3 — Etapas/estados configurables por admin. «hay etapas si, mas que nada estados.» /
«Configurables por admin (catálogo)». Catálogo `agente_estados` (nombre, color, orden,
es_final, activo) editable por admin; el agente mueve la actividad entre estados y el
tablero muestra una columna por estado en orden.

S4 — Vínculo opcional a entidades y actividades propias. «se vinculan muchas veces a
entidades pero tambien pueden ser activades propias.» Una actividad puede no tener
vínculo (propia), tener municipio y/o una entidad referenciada (`entidad_tipo` ∈
municipio | autodiagnostico | indicador | intervencion, `entidad_id`, `entidad_label`).

S5 — Gantt con dependencias. «El gant con dependencias». Vista Gantt: barras por
fecha_inicio/fecha_fin y flechas de dependencia entre actividades
(`agente_dependencias`); las dependencias se editan en el formulario de la actividad.

S6 — Calendario ajustable por agente. «el calendario que sea ajustable por agente
principalmente». Vista calendario mensual; el filtro de agente es un selector (admin:
todos los agentes o uno; agente: el propio), y las actividades se pintan en los días
entre inicio y fin.

S7 — Formularios con checklist. «Formularios con checklist lo vamos  a hacer» /
«Campos personalizados de la actividad». El admin define campos personalizados
(`agente_campos`: nombre, tipo texto|numero|fecha|opcion|boolean|checklist, config,
requerido, orden, activo); el agente los completa en el formulario de la actividad
(valores en `agente_valores.valor` jsonb; checklist = mapa `{item: true|false}`).

S8 — Adjuntos en bucket nuevo `agentes`. «Adjuntos usamos un bucket uevo de agentes».
Bucket privado `agentes`; se guarda el path `{id_usuario}/{id_actividad}/{archivo}` en
`agente_adjuntos`, nunca una URL pública; descarga con sesión (signed URL / download).

S9 — Acceso. «En relacion al acceso es el admin configura los campos para los agentes y
lo demas es de cada uno.» / «Cada agente lo suyo; admin ve todo». RLS: cada usuario ve y
edita sus propias actividades, dependencias, valores y adjuntos; `is_admin()` ve y edita
todo y es el único que escribe los catálogos `agente_estados` y `agente_campos`.

S10 — Rama nueva. «armarlo en otra rama». Trabajo en `feat/organizacion-agentes`; sin
push ni merge.

S11 — Eventos como tema aparte dentro del módulo. «los eventos se pongan como un modal
mas dentro del modulo de actividades por que eso es un tema aparte». Entidad propia
`agente_eventos` (título, fecha, descripción) con valores en `agente_evento_valores`;
el tablero y el Gantt siguen mostrando solo actividades.

S12 — Formulario de eventos configurable por admin. «y deberia tener su formulario
propio modificable por el Admin». Definiciones en `agente_evento_campos` (mismos
tipos que las actividades: texto, numero, fecha, opcion, boolean, checklist),
editables por admin en `/admin/agentes` (tab "Campos de eventos").

S13 — Calendario propio de eventos. «y su propio calendario con la fecha de la
actividad y la descripcion.» Tab "Eventos" dentro de `/actividades` con calendario
mensual propio y listado del mes (fecha, título, descripción); alta/edición según
«Tab propio + click en el día» (click en un día crea el evento con esa fecha, click en
un evento lo edita) y visibilidad «Solo en el calendario».

## Tasks

| ID | Specs | Ruta | Commit | Estado |
|---|---|---|---|---|
| T1 | S1-S4, S8, S9 | SQL `supabase/agente_actividades.sql` | `fc14a82` | hecho |
| T2 | S4, S5, S7, S8 | `src/lib/agentes.js` | `008d696` | hecho |
| T3 | S3, S7, S9 | `/admin/agentes` → `AgentesConfig.jsx` | `008d696` | hecho |
| T4 | S1-S4, S7, S8, S9 | `/actividades` → `Actividades.jsx` + `ActividadModal.jsx` | `f2072f3` | hecho |
| T5 | S5 | `src/components/GanttActividades.jsx` | `f2072f3` | hecho |
| T6 | S6 | `src/components/CalendarioActividades.jsx` | `f2072f3` | hecho |
| T7 | S11, S13 | SQL `supabase/agente_eventos.sql` | `d8574e6` | hecho |
| T8 | S11, S12 | `EventoModal.jsx`, `CalendarioEventos.jsx`, `CampoPersonalizadoInput.jsx` (refactor `ActividadModal`) | `d8574e6` | hecho |
| T9 | S12, S13 | tab "Campos de eventos" en `/admin/agentes` + tab "Eventos" en `/actividades` | `d8574e6` | hecho |

## Log

L1 (pedido original, verbatim): «Necesitariamos hacer una rama nueva en la cual armar
una especie de modulo de organizacion para actividades de los agentes de MUNA. Donde
releven sus tareas y actividades basicamente un backlog de cada agente con algunas
herramientas tipo diagrama gant calendario formularios adjuntos y demas. Todavia tengo
que relevarlo bien pero la idea seria esa armarlo en otra rama.»

L2 (relevamiento, verbatim): «es un tecnico, si tiene esos campos como basicos hay
etapas si, mas que nada estados. se vinculan muchas veces a entidades pero tambien
pueden ser activades propias. El gant con dependencias / el calendario que sea
ajustable por agente principalmente / Formularios con checklist lo vamos  a hacer /
Adjuntos usamos un bucket uevo de agentes / En relacion al acceso es el admin configura
los campos para los agentes y lo demas es de cada uno.»

L3 (decisiones estructuradas): Agente → «Usuario existente con rol técnico municipal»;
Estados → «Configurables por admin (catálogo)»; Campos → «Campos personalizados de la
actividad»; Visibilidad → «Cada agente lo suyo; admin ve todo».

L4: rama `feat/organizacion-agentes` creada desde `main` (tras pull a `f3eea8e`) antes
de este documento. Mirror de memoria (Engram) no disponible en la sesión: sin tools
`mem_*`.

L5 (verificación): `npm run build` ✓; `eslint` sin errores en los archivos nuevos
(baseline del repo: 67 errores preexistentes, incluidos 2 de `SlideBar.jsx` ajenos a
este cambio). Sin verificación funcional contra Supabase: el script
`supabase/agente_actividades.sql` queda pendiente de aplicar en el SQL editor; la
página `/actividades` y `/admin/agentes` requieren login real. `git config user.name`
/`user.email` se setearon a nivel local del repo (identidad de los commits previos)
porque no había identidad configurada.

L6 (eventos, verbatim): «Lo que deberia psara ahora es que los eventos se pongan como
un modal mas dentro del modulo de actividades por que eso es un tema aparte. Como lo
ves?» + respuesta propia: «y deberia tener su formulario propio modificable por el
Admin y su propio calendario con la fecha de la actividad y la descripcion.» +
«Tab propio + click en el día» + «Solo en el calendario».

L7: el dueño del Supabase aplica los scripts SQL cuando pida el MR a `main` (no se
aplican durante el desarrollo). `npm run build` ✓ y eslint limpio en los archivos de
eventos tras `d8574e6`.

L8 (hardening SQL): revisión estática pedida por el usuario («y estamos seguros que ese
sql va correr sin errores?»): `agente_actividades.idmunicipio` pasa a `bigint` (mismo
tipo que las FK de `herramientas_informes.sql` / `indicadores_estructura.sql` a
`municipios(id)`); `is_admin()` calificado como `public.is_admin()` (igual que los
scripts existentes); se agregan `revoke all ... from anon, authenticated` + `grant` a
`authenticated` en las 9 tablas, siguiendo `indicadores_estructura.sql`. No se ejecutó
contra el Supabase real: lo aplica el dueño del Supabase en el MR a `main`.
