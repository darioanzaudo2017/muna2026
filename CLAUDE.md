# CLAUDE.md — muna2026

## Identidad del proyecto

- **Nombre:** muna2026
- **Cliente:** Defensoría de Niñas, Niños y Adolescentes de Córdoba — en convenio con UNICEF
- **Programa:** Autodiagnóstico Municipal de Protección de NNyA (consultores MUNA + técnicos municipales)
- **Tipo:** SPA municipal (se planea PWA — aún sin service worker ni manifest)
- **Supabase project-ref:** `nqxitcfkezegxdlbvxmd`
- **Deploy:** Vercel (.vercel.app) — rama `main`; Edge Functions se despliegan con `supabase functions deploy`
- **Estado:** En desarrollo activo — autodiagnóstico (formulario + export Word/PDF), plan de acción, indicadores con mediciones e informes, herramientas con informes IA, identidad visual

---

## Stack técnico

| Tecnología | Versión |
|---|---|
| React | 19.2.6 |
| Vite | 8.0.12 |
| TailwindCSS | 4.3.0 |
| react-router-dom | 7.17.0 |
| @supabase/supabase-js | 2.107.0 |
| @sentry/react | 10.56.0 |
| lucide-react | 1.17.0 |
| docx (export Word) | 9.7.1 |
| jspdf + jspdf-autotable (export PDF) | 4.2.1 / 5.0.8 |

Cliente sin TypeScript — todo JSX puro. La Edge Function (`supabase/functions/generar-informe/index.ts`) sí es TypeScript (Deno).
No hay librería de Excel: el export "Excel" es CSV con `;` y BOM UTF-8.

---

## Estructura de carpetas

```
src/
  pages/          # Vistas principales (una por ruta, export default)
  components/     # Reutilizables — SeccionCard/PreguntaField/MunicipioCard sin uso (dead code)
  context/        # AuthContext (sesión de usuario)
  hooks/          # useSecciones (en uso); useAutodiagnostico.js es dead code (offline queue, nunca se importa)
  lib/            # supabase.js, sentry.js, y la lógica de negocio/export
  assets/word/    # fuentes e imágenes embebidas en el export Word
supabase/
  *.sql           # scripts de schema aplicados a mano en el SQL editor
  functions/generar-informe/index.ts   # Edge Function (OpenAI)
```

### Módulos de `src/lib/`

| Archivo | Rol |
|---|---|
| `supabase.js` | Cliente + `getOrCreateAutodiagnostico(idMunicipio, anio)` |
| `sentry.js` | Sentry (solo producción, tracesSampleRate 0) |
| `autodiagnosticoData.js` | Query y formateo compartido del autodiagnóstico para export (incluye `tabla` y checklists) |
| `numeracionPreguntas.js` | Numeración global de preguntas por cohorte (saltea `es_continuacion`) |
| `wordAutodiagnostico.js` | Export DOCX fiel al documento base UNICEF/MUNA (fuentes e imágenes embebidas) |
| `pdfAutodiagnostico.js` | Export PDF del autodiagnóstico completo |
| `indicadores.js` | Schema de valores, paginación (`traerTodo`), agregación, filtros y export CSV/PDF |
| `informeMunicipio.js` | Tendencias/logros/faltantes del municipio por cuatrimestre |
| `informeEjecutivo.js` | Payload filtrado por privacidad para la IA + descarga Word del informe |
| `formatoInforme.js` | Parser de texto plano del informe + estilos institucionales |
| `exportarMunicipios.js` | Export CSV/PDF de la lista de contactos (admin) |
| `contactosMunicipio.js` | Nombres canónicos de columnas de contacto/intendente |
| `marca.js` | Nombre/subtítulo/iniciales de la app centralizados |
| `translateSafeguard.js` | Evita que las mutaciones del DOM de Google Translate rompan React |

### Componentes nuevos en `src/components/`

- `AreaOrdenanza.jsx` — editor tri-estado de área/ordenanza + upload privado de la ordenanza
- `ContactosMunicipio.jsx` — editor de intendente y contactos
- `ListaIndicadores.jsx` — carga de mediciones del municipio, estados, adjuntos y progreso
- `PaginaIndicadores.jsx` — layout, modal y filtros compartidos de indicadores
- `DocumentoInforme.jsx` — render imprimible del informe IA
- `VisorAdjunto.jsx` — previsualización/descarga autenticada de adjuntos privados (imagen/PDF/Word)

---

## Rutas (`src/App.jsx`)

`P` = `ProtectedRoute` (solo autenticación); `V` = `PublicRoute` (solo anónimo). Ninguna ruta chequea rol — el gating admin es in-page.

| Ruta | Página | Guard |
|---|---|---|
| `/login`, `/register`, `/forgot-password` | `Login`, `Register`, `ForgotPassword` | V |
| `/reset-password` | `ResetPassword` (requiere sesión de recuperación) | — |
| `/` | `MunicipiosList` | P |
| `/identidad-visual` | `IdentidadVisual` | P |
| `/admin/usuarios` | `UserManagement` | P |
| `/admin/preguntas` | `QuestionConfig` | P |
| `/admin/lineas-tematicas` | `LineasTematicasConfig` | P |
| `/admin/indicadores` | `IndicadoresConfig` | P |
| `/admin/indicadores/informe` | `IndicadoresInforme` | P |
| `/municipio/:id` | `MunicipioDashboard` | P |
| `/municipio/:id/herramientas` | `Herramientas` | P |
| `/municipio/:id/informe` | `InformeMunicipio` | P |
| `/municipio/:id/indicadores` | `IndicadoresMunicipio` | P |
| `/municipio/:id/autodiagnostico/:idAutodiagnostico` | `AutodiagnosticoLayout` | P |
| `/municipio/:id/seccion/:idSeccion` | `SeccionRedirect` | P |
| `/municipio/:id/plan-de-accion` | `PlanDeAccion` | P |
| `/municipio/:id/plan-de-accion/resumen` | `PlanDeAccionResumen` | P |

---

## Base de datos (Supabase)

### Tablas principales

| Tabla | Descripción |
|---|---|
| `municipios` | Municipios del programa (`id_cohorte` define la cohorte). Columnas de intendente/contactos/área/ordenanza |
| `lista_municipios` | Catálogo para alta de municipios (datalist en "Nuevo municipio") — insert si falta antes de insertar en `municipios` |
| `autodiagnosticos` | Un registro por municipio/año/cohorte. Columna `idmunicipio` (sin guión bajo) |
| `respuestas` | Respuestas del formulario. FK: `id_autodiagnostico` (con guión bajo) |
| `secciones` | Secciones del cuestionario (por cohorte) |
| `preguntas` | Preguntas activas con `tipo`, `requerida`, `es_continuacion`, `config` jsonb |
| `opciones_pregunta` | Opciones para preguntas tipo opcion/array/tabla |
| `cohortes` | Cohortes (`numeracion_global` activa la numeración continua de preguntas) |
| `profiles` | Perfil de usuario vinculado a `auth.users` |
| `user_municipios` | Asignación usuario ↔ municipio |

### Tablas del Plan de acción

| Tabla | Descripción |
|---|---|
| `lineas_municipio` | Líneas temáticas del plan por municipio (con `id_cohorte`). FK: `idmunicipio` |
| `lista_lineas_tematicas` | Catálogo de líneas temáticas |
| `acciones` | Acciones dentro de una línea |
| `metas_linea` | Metas por línea |
| `metas_acciones` | Pivot meta ↔ acción (se sincroniza: delete vínculos viejos + reinsert) |
| `intervenciones` | Intervenciones (adjuntos en bucket privado `intervenciones`) |

### Tablas de Indicadores (`supabase/indicadores_*.sql`)

| Tabla | Descripción |
|---|---|
| `indicador_categorias` | Ejes / dimensiones / niveles / evidencias. Read autenticado, write admin |
| `indicador_escala_niveles` | Escala canónica 0–5. Read autenticado, write admin |
| `indicadores` | Definiciones por cohorte con `config` jsonb. Write admin; lectura municipal solo activos y visibles |
| `indicador_periodos` | Ventanas de reporte por cohorte (cuatrimestres). Read autenticado, write admin |
| `indicador_mediciones` | Mediciones (jsonb) por indicador/municipio/periodo. Técnico carga pendientes; admin revisa/borra |
| `indicador_eje_lineas` | Mapeo eje ↔ línea temática (admin insert/delete) |
| `indicador_textos` | Textos introductorios/escala/cierre/dimensión editables (write admin) |

- Trigger `indicador_medicion_antes()` (`indicadores_estructura.sql`): asigna periodos abiertos, valida consistencia de cohorte y protege mediciones aprobadas de periodos cerrados.
- `indicadores_piloto.sql`: seed de 36 indicadores (Transversal / Primera infancia) para cohorte 2.
- `indicadores_estructura_rollback.sql`: dropea las 5 tablas de estructura y la función del trigger.
- **No se crearon ni modificaron funciones SECURITY DEFINER** (`is_admin`, `can_access_municipio`, `my_municipios`, `handle_new_user` siguen igual). Si se agregan definiciones por cohorte (p.ej. cohorte 2), primero verificar si el cambio afecta datos de cohorte 1.

### Tablas de Herramientas IA (`supabase/herramientas_informes.sql`)

| Tabla | Descripción |
|---|---|
| `informes_ia` | Borradores versionados de informe por municipio/periodo (máx. 5 versiones). FK municipio/periodo/users. SELECT por acceso municipal, UPDATE/DELETE admin, sin INSERT de cliente (lo hace la Edge Function con service role) |
| `informes_ia_texto` | Texto del informe separado: admin siempre; municipio solo tras aprobación |

### RLS

Todas las tablas tienen RLS activo. Patrón dominante:
- SELECT/UPDATE/INSERT → `can_access_municipio(idmunicipio)`
- DELETE → `is_admin()`
- Datos de referencia (preguntas, secciones, opciones) → `auth.uid() IS NOT NULL`
- Tablas de indicadores/admin → lectura autenticada, escritura `is_admin()`

### Storage (buckets)

| Bucket | Acceso | Uso |
|---|---|---|
| `intervenciones` | privado | adjuntos de intervenciones, mediciones de indicadores y ordenanzas; rutas por carpeta de municipio |
| `identidad-visual` | privado (signed URLs) | logos, manuales y recursos institucionales |

Los adjuntos nuevos guardan **paths privados**, nunca URLs públicas; se descargan con sesión (`VisorAdjunto`).

### Tipos de pregunta y `config` jsonb

`texto` | `numero` | `boolean` | `opcion` | `array` | `tabla`

- `tabla`: `config.modo` ∈ `"fijo"` | `"dinamico"` | `null` (= grupos); `config.columnas[]`; los datos van a `valor_array`. La UI de config usa `fijo`/`dinamico`/`grupos` y persiste `null` para grupos.
- `array`: puede usar `config.presentacion = "cuadro"` y `config.notas_pie`.

### Cohortes y numeración de preguntas

- Al crear un autodiagnóstico se snapshot-ea `municipios.id_cohorte`; las secciones y preguntas se filtran por esa cohorte (`src/lib/supabase.js`, `AutodiagnosticoLayout.jsx`).
- Las entidades del plan también llevan/filtran `id_cohorte`.
- Con `cohortes.numeracion_global = true`, la numeración es continua por cohorte; `preguntas.es_continuacion = true` no recibe número (`src/lib/numeracionPreguntas.js`).
- Las páginas de indicadores (config e informe) hoy hard-codean `COHORTE = 2` — pendiente parametrizar.

### Columnas quirk importantes

- `autodiagnosticos.idmunicipio` — **sin** guión bajo
- `respuestas.id_autodiagnostico` — **con** guión bajo
- `municipios.id_cohorte` — cohorte del municipio

### Funciones SECURITY DEFINER (no modificar sin justificación)

`is_admin()` | `can_access_municipio(id)` | `my_municipios()` | `handle_new_user()`

---

## Edge Functions

### `supabase/functions/generar-informe` (Deno / TypeScript)

- Genera un borrador de informe ejecutivo en español a partir de un payload JSON de municipio/periodo; persiste input/modelo/texto en `informes_ia` (máx. 5 versiones).
- Auth: reenvía el `Bearer` del caller a un cliente anon, `auth.getUser()`, chequeo de acceso municipal por RLS y validación de periodo/cohorte; `enfoque` requiere `is_admin()`.
- Llama a OpenAI `POST /v1/chat/completions` con modelo configurable, mensajes sistema + JSON de usuario (`OPENAI_API_KEY`, `OPENAI_MODEL`).
- Request: `{ idMunicipio, idPeriodo, datos, enfoque? }` (límite 60k chars el JSON, 500 el enfoque). Respuesta: `{ id }` o `{ error }`.
- Secrets: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (auto-inyectados por Supabase) + `OPENAI_API_KEY`, `OPENAI_MODEL`.

---

## Roles de usuario

| Rol | Descripción |
|---|---|
| `admin` | Consultores MUNA de la Defensoría — gestión global |
| `tecnico_municipal` | Técnico de cada municipio — completa el diagnóstico, plan de acción y mediciones de indicadores |
| `visor` | Solo lectura — puede ver resultados |

---

## Variables de entorno

```env
VITE_SUPABASE_URL=       # URL del proyecto Supabase
VITE_SUPABASE_ANON_KEY=  # Anon key (pública, va al bundle)
VITE_SENTRY_DSN=         # DSN de Sentry (público por diseño)
```

Frontend: variables `VITE_*` en Vercel — nunca en código.
Edge Function: `OPENAI_API_KEY` y `OPENAI_MODEL` como secrets de Supabase (`supabase secrets set`), nunca en el repo ni en el bundle.
La `SUPABASE_SERVICE_ROLE_KEY` solo existe dentro de la Edge Function (server-side), jamás en el cliente.

---

## Módulos y estado

| Módulo | Estado |
|---|---|
| Login / Register / Recuperar contraseña | ✅ Funcional (`ForgotPassword`, `ResetPassword`) |
| Lista de municipios | ✅ Funcional (export CSV/PDF de contactos para admin) |
| Dashboard municipio | ⚠️ Mixto — secciones/progreso reales; `actionsList` mock y `SECCIONES_TEMPLATE` solo para iconos |
| Autodiagnóstico | ✅ Funcional (por cohorte, todos los tipos, numeración global, export Word/PDF) |
| Plan de acción | ✅ Funcional (CRUD completo: líneas, acciones, metas, intervenciones + adjuntos privados, cohortes, editor de tablas, export Word) |
| Área local / Ordenanza / Contactos | ✅ Funcional (`AreaOrdenanza`, `ContactosMunicipio`, `VisorAdjunto`) |
| Indicadores | ✅ Funcional (config admin, mediciones por municipio, informe agregado, informe municipal) |
| Herramientas (informes IA) | ✅ Funcional (Edge Function `generar-informe`, versiones, aprobación, export Word) |
| Identidad visual | ✅ Funcional (logos/manuales/recursos con signed URLs, admin) |
| Admin usuarios | ✅ Funcional |
| Config preguntas | ✅ Funcional (incluye crear/editar/filtrar tipo `tabla`) |
| Líneas temáticas (catálogo) | ✅ Funcional (`LineasTematicasConfig`) |

---

## Convenciones de código

- Componentes en `pages/` — una página por archivo, `export default`.
- Llamadas a Supabase: mezcladas entre `lib/` y directo en componentes — migrar progresivamente a `services/`.
- `getOrCreateAutodiagnostico(idMunicipio, anio)` — patrón con `.maybeSingle()` + retry en conflicto.
- Guardado de respuestas: upsert manual (UPDATE si tiene `id`, INSERT si no) — NO usar `.upsert()` de Supabase.
- Paginación: usar `traerTodo()` para superar el límite de 1000 filas de Supabase (`src/lib/indicadores.js`).
- Informes de indicadores: solo las mediciones **aprobadas** alimentan reportes.
- Adjuntos: guardar paths privados en Storage, nunca URLs públicas; mostrar con `VisorAdjunto`.
- Export: Word con `docx`, PDF con `jspdf` + `jspdf-autotable`, "Excel" como CSV `;` + BOM.
- Toast: `showToast(mensaje, 'success'|'error')` duplicado en `AutodiagnosticoLayout`, `PlanDeAccion`, `IdentidadVisual`; `showNotification` equivalente en `QuestionConfig`, `UserManagement`, `LineasTematicasConfig` (no hay util compartido).
- Design system: paleta oficial DDNA (naranja `#ff7f11`, azul `#3777ff`, magenta `#bf1363`, navy `#0b196d`), fuente Inter + Baloo 2 para títulos, tokens Tailwind custom (`text-on-surface`, `bg-surface-container`, etc.). La app no tiene tema oscuro: `@custom-variant dark` está restringido a la clase `.dark`.
- `marca.js` centraliza nombre/subtítulo/iniciales de la app.
- En `main.jsx` se instala `translateSafeguard` al arranque.

---

## Lo que NO hacer

- Nunca escribir keys o tokens en archivos de código
- Nunca deshabilitar RLS
- Nunca usar `service_role` key en el cliente (solo la Edge Function la usa)
- Variables `VITE_*` solo para valores públicos — nunca secrets
- Nunca hacer `git push` a main sin verificar Sentry primero
- Nunca modificar funciones SECURITY DEFINER sin justificación explícita
- No usar `.single()` para SELECT que puede no encontrar fila — usar `.maybeSingle()`
- No guardar URLs públicas de adjuntos privados en la base

---

## Pendientes conocidos

- [ ] Año inconsistente: el código usa `anio=2025` (default en `supabase.js` y `App.jsx`) pero la UI dice "Autodiagnóstico Municipal 2026"
- [ ] Indicadores: cohorte 2 hard-codeada en `IndicadoresConfig.jsx` e `IndicadoresInforme.jsx` — parametrizar por `municipios.id_cohorte`
- [ ] Dashboard municipio: reemplazar el mock restante (`actionsList`; `SECCIONES_TEMPLATE` solo para iconos)
- [ ] Progreso aprox. en MunicipiosList: 1 query por municipio (N+1); el denominador ya es dinámico por cohorte
- [ ] Protección de rutas admin: gating solo in-page (client-side), no a nivel de ruta
- [ ] RLS Plan de acción: las políticas de `lineas_municipio`, `acciones`, `metas_linea`, `metas_acciones`, `intervenciones` no están verificadas en el repo (el cliente ya filtra `metas_acciones` por municipio)
- [ ] RLS `respuestas`: reemplazar `auth.uid() IS NOT NULL` por `can_access_municipio()` — SQL listo, aplicar después de confirmar deploy estable
- [ ] RLS tablas de indicadores / `informes_ia`: verificar que las políticas de `indicadores_estructura.sql` y `herramientas_informes.sql` estén aplicadas y probadas
- [ ] `servicios_municipales`: tabla vacía, pendiente migración de datos
- [ ] Sentry user context: agregar municipio/usuario a los eventos para mejor trazabilidad
- [ ] Dead code: eliminar `useAutodiagnostico.js`, `mockData.js`, `SeccionCard`, `PreguntaField`, `MunicipioCard`, `App.css`, `DESIGN (2).md`
- [ ] PWA: agregar service worker + manifest (hoy es SPA)
