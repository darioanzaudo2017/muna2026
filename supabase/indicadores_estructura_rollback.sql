-- Deshace indicadores_estructura.sql. Borra también lo cargado en estas tablas.
begin;
drop table if exists public.indicador_mediciones;
drop table if exists public.indicador_periodos;
drop table if exists public.indicadores;
drop table if exists public.indicador_escala_niveles;
drop table if exists public.indicador_categorias;
drop function if exists public.indicador_medicion_antes();
commit;
