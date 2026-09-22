---
name: consultar-captura
description: Consultar con SELECT la base SQLite de captura de perfiles (datos/captura.db) del proyecto tellevo-perfiles. Solo lectura; rechaza INSERT/UPDATE/DELETE/DDL/PRAGMA/ATTACH. Devuelve tablas, esquema y filas en texto o JSON.
---

# consultar-captura

Consultar en **solo lectura** la base SQLite `datos/captura.db` de este proyecto
(captura offline de perfiles de conductor y pasajero).

## Cómo correr las consultas

Script de ayuda en la raíz de la skill. Siempre desde la raíz del proyecto:

```bash
node .agents/skills/consultar-captura/consultar.mjs "<SELECT ...>"
node .agents/skills/consultar-captura/consultar.mjs --tablas
node .agents/skills/consultar-captura/consultar.mjs --esquema <tabla>
node .agents/skills/consultar-captura/consultar.mjs --json "<SELECT ...>"      # salida JSON
node .agents/skills/consultar-captura/consultar.mjs --bd datos/captura.db "SELECT ..."
```

- `--bd <ruta>` acepta ruta absoluta u otra base del proyecto (por defecto `datos/captura.db`).
- Sin filas el comando termina en silencio (exit 0).
- Errores (SQL inválido, sentencia no-SELECT) van por stderr con exit 1.

## Reglas duras (en el código, no confiar en el prompt)

1. **Solo `SELECT`**. `INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, `CREATE`,
   `REPLACE`, `ATTACH`, `DETACH`, `PRAGMA`, `VACUUM`, `REINDEX`, `ANALYZE`,
   `WITH ... DELETE/UPDATE` y varios statement-por-llamada se rechazan con error.
2. La base se abre con `open` de solo lectura. Si el archivo no existe, error claro
   (nunca se crea una base vacía por accidente).
3. `PRAGMA query_only = ON` por si el bloqueo primario falla.

## Qué hay en la base

Esquema espejo de las tablas reales de Tellevo. Los `id` reales los pone la base
de destino al volcar: aquí no hay columna `id` en las tablas de captura; la clave
local es `captura_uuid` (UUID v4). Ver `server/bd/esquema.js` (fuente de verdad del
esquema vigente) y `AGENTS.md` § 2 (nombres físicos de columna).

| Tabla | Clave local | Contiene |
|---|---|---|
| `usuario_empresa_capturado` | `captura_uuid` | Perfil capturado: `captura_tipo_perfil` ('conductor'/'pasajero'), `name`, `lastname`, `email`, `rut`, `banco_id`, `numero_cuenta`, `tipo`, `celular`, `codigo_pais`, `empresa_id`, `es_vigente`, `captura_fecha`, `captura_volcado_en` |
| `preferencia_persona_capturada` | `captura_uuid`, FK `captura_perfil_uuid` | Tramos del pasajero: `tipo_viaje` ('IDA'/'VUELTA'), `origen_direccion`, `origen_latitud`, `origen_longitud`, `destino_direccion`, `latitud_trabajo`, `longitud_trabajo` (destino va en columnas "trabajo": la tabla real no tiene `destino_latitud`), y las columnas `captura_..._exacta` con la dirección sin recortar |
| `ruta_capturada` | `captura_uuid`, FK `captura_perfil_uuid` | Tramos del conductor: `captura_tipo_viaje` ('IDA'/'VUELTA'), `txt_origen`, `origen_latitud`, `origen_longitud`, `txt_destino`, `destino_latitud`, `destino_longitud`, `fecha_creacion` |
| `bancos` | `id` | Catálogo: `nombre_corto`, `nombre_largo` |
| `empresa` | `id` | Catálogo: `nombre`, `dominio`, `codigo_pais` |
| `tipo_cuenta` | `id` | Catálogo: `nombre`, `descripcion` |
| `captura_origen_catalogos` | — | `origen`, `fecha_snapshot` de la siembra |
| `captura_version_esquema` | — | `version`, `aplicada_en` de la migración vigente |

## Convenciones al consultar

- **Nombres de columna FÍSICOS** (`numero_cuenta`, `txt_origen`, `latitud_trabajo`).
  No citar los nombres de la anotación JPA (`numeroCuenta`, `txtOrigen`):
  fallan con `no such column`. Verificado 2026-09-13 contra `information_schema`.
- **Las coordenadas son TEXT** (cadena exacta de Google), no números. No operarlas
  aritméticamente sin `CAST(... AS REAL)`. El volcado las convierte a
  `double precision`; esa conversión no existe aquí.
- **Espera 0 o 1 fila por tramo**: `UNIQUE (captura_perfil_uuid, tipo_viaje)` y
  su equivalente en `ruta_capturada`. Un perfil tiene a lo más un tramo IDA y uno VUELTA.
- **`captura_volcado_en` NULL significa no volcado**. Útil para filtrar lo pendiente:
  `WHERE captura_volcado_en IS NULL`.
- Cualquier duda de esquema vigente: `.schema` o leer `server/bd/esquema.js`.
