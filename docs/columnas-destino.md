# Columnas físicas de las tablas de destino

> **Descripcion corta:** Referencia de las columnas físicas de las tablas de destino de `tellevoappdb` (copia en `uss-datos`).
>
> **Descripcion larga:** Snapshot del 2026-09-13 de `information_schema.columns` en asus que documenta el hallazgo camelCase en las entidades JPA frente a snake_case en la base, y detalla `usuario_empresa`, `preferencia_persona`, `ruta`, `disponibilidad` y catálogos, con coordenadas como texto y direcciones con copia sin recortar.

Snapshot tomado el **2026-09-13** de `tellevoappdb` en asus (`192.168.100.14:17432`), leyendo
`information_schema.columns`.
Es la referencia de la que salen los nombres de las columnas espejo del esquema SQLite.

## Hallazgo: las entidades JPA declaran camelCase, la base usa snake_case

Las entidades de `core-empresas` declaran tres columnas en camelCase que **no existen con ese nombre**
en PostgreSQL.
Hibernate aplica una estrategia de nombres que las convierte, así que el nombre físico es otro:

| Entidad JPA | `@Column(name = ...)` | Nombre físico real |
|---|---|---|
| `UsuarioEmpresaEntity` | `numeroCuenta` | `numero_cuenta` |
| `RutaEntity` | `txtOrigen` | `txt_origen` |
| `RutaEntity` | `txtDestino` | `txt_destino` |
| `BancoEntity` | `NOMBRE_CORTO` | `nombre_corto` |
| `BancoEntity` | `NOMBRE_LARGO` | `nombre_largo` |

Las columnas espejo de este proyecto usan **el nombre físico**, no el de la anotación.
Consultar la base citando el nombre de la anotación falla con `column "NOMBRE_CORTO" does not exist`.

## `usuario_empresa` - destino del perfil

| Columna | Tipo | Nulo | Se captura |
|---|---|---|---|
| `id` | integer | NO | no, lo asigna la base de destino |
| `name` | varchar(100) | NO | sí |
| `lastname` | varchar(100) | SI | sí |
| `email` | varchar(100) | SI | sí |
| `password` | varchar(100) | NO | no, en desuso; el adaptador real escribe cadena vacía |
| `photo_url` | varchar(1000) | SI | no, la foto está fuera de alcance |
| `es_vigente` | integer | NO | sí, constante `1` |
| `cambio_clave` | smallint | SI | no |
| `rut` | varchar(255) | SI | sí, solo conductor |
| `banco_id` | integer | SI | sí, solo conductor |
| `numero_cuenta` | varchar(255) | SI | sí, solo conductor |
| `tipo` | smallint | SI | sí, solo conductor (tipo de cuenta) |
| `celular` | bigint | SI | sí, con prefijo país incluido |
| `codigo_pais` | varchar(3) | NO | sí, constante `CL` |
| `empresa_id` | integer | NO | sí |
| `token` | varchar(100) | SI | no |
| `estado` | varchar | SI | no |
| `teminos_condiciones` | boolean | NO | no (el nombre viene con la errata desde la base) |
| `discapacidad` | boolean | SI | no |
| `photo_updated_at` | bigint | SI | no |
| `fecha_creacion` | timestamptz | SI | sí |

**Para el volcado:** `password`, `codigo_pais`, `empresa_id`, `es_vigente`, `name` y
`teminos_condiciones` son `NOT NULL`. De esas, la captura deja resueltas todas salvo
`password` (cadena vacía, como hace el adaptador real) y `teminos_condiciones`.

## Las coordenadas se guardan como TEXTO

En las dos tablas de tramos, las latitudes y longitudes son `TEXT`, no `REAL`: se guarda
exactamente la cadena que entregó Google, sin que ninguna capa la reinterprete como coma flotante.
El cero final de `-33.4420` sobrevive; como número sería `-33.442`.

**Consecuencia para el volcado:** hay que convertirlas, porque las columnas reales son
`double precision`:

```sql
origen_latitud::double precision
```

Es la única transformación que este esquema deja pendiente, y es deliberada: la decisión de
precisión la toma PostgreSQL al convertir, no la captura al guardar.

## Las direcciones tienen una copia sin recortar

Las columnas reales de dirección son `varchar(255)`. Además de la columna espejo, cada tramo guarda
`captura_origen_direccion_exacta` y `captura_destino_direccion_exacta` con el texto completo tal
como lo entregó Google.

Si alguna dirección excede los 255 caracteres, el volcado la truncará: esas dos columnas dejan
registrado qué decía el original, para poder revisarlo después. No se vuelcan (llevan prefijo
`captura_`).

## `preferencia_persona` - destino de los tramos del pasajero

| Columna | Tipo | Nulo | Se captura |
|---|---|---|---|
| `id` | integer | NO | no, lo asigna la base de destino |
| `usuario_id` | integer | NO | no, se resuelve al volcar el perfil |
| `tipo_viaje` | varchar(50) | SI | sí, `IDA` / `VUELTA` |
| `hora` | time | SI | no, fuera de alcance |
| `origen_latitud` | double precision | SI | sí, como texto (ver arriba) |
| `origen_longitud` | double precision | SI | sí, como texto (ver arriba) |
| `dias` | jsonb | SI | no, fuera de alcance |
| `latitud_trabajo` | double precision | SI | sí, es la latitud del destino |
| `longitud_trabajo` | double precision | SI | sí, es la longitud del destino |
| `origen_direccion` | varchar(255) | SI | sí |
| `destino_direccion` | varchar(255) | SI | sí |

El destino del pasajero se guarda en `latitud_trabajo` / `longitud_trabajo`: la tabla no tiene
`destino_latitud`. Es el nombre que quedó de cuando el destino era siempre el lugar de trabajo.

## `ruta` - destino de los tramos del conductor

| Columna | Tipo | Nulo | Se captura |
|---|---|---|---|
| `id` | integer | NO | no, lo asigna la base de destino |
| `usuario_id` | integer | NO | no, se resuelve al volcar el perfil |
| `descriptor` | text | NO | no |
| `origen` | geometry(Point) | SI | no, derivable de la latitud y longitud |
| `destino` | geometry(Point) | SI | no, derivable de la latitud y longitud |
| `fecha` | timestamptz | NO | no, marcada `@Deprecated` en la entidad |
| `txt_origen` | varchar(255) | NO | sí |
| `txt_destino` | varchar(255) | NO | sí |
| `distance` | varchar(20) | NO | no, fuera de alcance |
| `estado_id` | integer | NO | no |
| `tarifa_por_persona` | integer | NO | no, fuera de alcance |
| `comentarios` | varchar(255) | SI | no |
| `cantidad_asientos` | integer | SI | no, fuera de alcance |
| `cantidad_asientos_disponibles` | smallint | SI | no |
| `origen_latitud` | double precision | SI | sí, como texto (ver arriba) |
| `origen_longitud` | double precision | SI | sí, como texto (ver arriba) |
| `destino_latitud` | double precision | SI | sí, como texto (ver arriba) |
| `destino_longitud` | double precision | SI | sí, como texto (ver arriba) |
| `fecha_creacion` | timestamptz | SI | sí |
| `tiempo` | integer | SI | no |
| `disponibilidad_id` | integer | SI | no, se resuelve al volcar |
| `ruta_geom` | geometry(LineString) | SI | no |
| `polyline_original` | text | SI | no |
| `version` | bigint | NO | no, lo maneja Hibernate |

**Para el volcado:** `ruta` tiene varias columnas `NOT NULL` que esta captura no toma
(`descriptor`, `fecha`, `distance`, `estado_id`, `tarifa_por_persona`, `version`).
Quien implemente el volcado tendrá que darles un valor; no es un descuido de la captura, es que
son datos de la operación del viaje y no del alta de la persona.

## `disponibilidad` - de dónde sale el sentido del conductor

`ruta` no tiene columna de sentido: cuelga de `disponibilidad` por `disponibilidad_id`, y es
`disponibilidad.tipo_viaje` (varchar(50)) el que dice `IDA` o `VUELTA`.
Por eso en la tabla espejo `ruta_capturada` el sentido viaja como `captura_tipo_viaje`, con el
prefijo local: no es una columna de `ruta`.

## Catálogos

| Tabla | Columnas | Filas en el snapshot |
|---|---|---|
| `bancos` | `id` (smallint), `nombre_corto`, `nombre_largo` | 40 |
| `tipo_cuenta` | `id` (smallint), `nombre`, `descripcion` | 3 |
| `empresa` | `id`, `nombre`, `dominio`, `codigo_pais`, `pin`, `orden` | 15 |

Banco Estado es `id = 1` (`ESTADO` / `Estado`) y Cuenta Rut es `id = 3`, que son los dos que usa
la regla de auto-completado de número de cuenta.
