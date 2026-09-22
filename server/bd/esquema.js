/**
 * Esquema SQLite espejo de las tablas reales de Tellevo.
 *
 * DOS CLASES DE COLUMNAS
 *
 * Las columnas que se vuelcan llevan el nombre FISICO exacto de la tabla real
 * de destino (ver `docs/columnas-destino.md`: la entidad JPA dice `numeroCuenta`
 * pero PostgreSQL tiene `numero_cuenta`). Las propias de la captura llevan
 * prefijo `captura_`.
 *
 * La regla de volcado queda así mecánica: se vuelca todo lo que no empieza con
 * `captura_`. Sin esa convención, cada columna nueva obligaría a decidir caso a
 * caso cuál viaja y cuál no.
 *
 * POR QUE NO HAY COLUMNA `id`
 *
 * Los `id` reales los asigna la base de destino en el INSERT. Guardar uno local
 * solo invitaría a confundirlo con el real. La clave local es un UUID, que
 * además sobrevive a juntar los archivos de varias instalaciones: tres notebooks
 * con enteros autoincrementales producirían tres registros con `id = 1`.
 *
 * POR QUE TRES TABLAS Y NO UNA
 *
 * Los tramos del pasajero van a `preferencia_persona` y los del conductor a
 * `ruta`, con nombres de columna distintos para lo mismo. Unificarlos obligaría
 * a inventar nombres neutros y traducirlos al volcar, que es justo lo que este
 * esquema existe para evitar.
 */

import { migrar, versionRegistrada } from "./migraciones.js";

// 2: las coordenadas pasaron de REAL a TEXT y se agregaron las columnas de
// dirección exacta. Una base creada con la versión 1 no es compatible.
// 3: días y hora de cada tramo. En el pasajero son columnas espejo de
// preferencia_persona (dias jsonb, hora time); en el conductor van con prefijo
// captura_ porque ruta no las tiene: en la base real viven en disponibilidad.
export const VERSION_ESQUEMA = 3;

const SENTIDOS = "('IDA', 'VUELTA')";

export const SENTENCIAS_ESQUEMA = [
  `CREATE TABLE IF NOT EXISTS captura_version_esquema (
     version INTEGER NOT NULL,
     aplicada_en TEXT NOT NULL
   ) STRICT`,

  // --- Perfil: espejo de usuario_empresa ---
  `CREATE TABLE IF NOT EXISTS usuario_empresa_capturado (
     captura_uuid        TEXT    NOT NULL PRIMARY KEY,
     captura_tipo_perfil TEXT    NOT NULL CHECK (captura_tipo_perfil IN ('conductor', 'pasajero')),
     captura_instalacion TEXT    NOT NULL,
     captura_fecha       TEXT    NOT NULL,
     captura_volcado_en  TEXT,

     name          TEXT    NOT NULL,
     lastname      TEXT    NOT NULL,
     email         TEXT    NOT NULL UNIQUE,
     rut           TEXT,
     banco_id      INTEGER,
     numero_cuenta TEXT,
     tipo          INTEGER,
     celular       INTEGER NOT NULL,
     codigo_pais   TEXT    NOT NULL,
     empresa_id    INTEGER NOT NULL,
     es_vigente    INTEGER NOT NULL,
     fecha_creacion TEXT   NOT NULL
   ) STRICT`,

  // --- Tramos del pasajero: espejo de preferencia_persona ---
  // El destino va en las columnas de "trabajo": la tabla real no tiene
  // destino_latitud, es el nombre que quedó de cuando el destino era siempre el
  // lugar de trabajo.
  //
  // Las coordenadas son TEXT, no REAL: se guarda exactamente la cadena que
  // entregó Google. Al volcar se convierten a `double precision`, que es donde
  // la decisión de precisión la toma PostgreSQL y no este proyecto.
  `CREATE TABLE IF NOT EXISTS preferencia_persona_capturada (
     captura_uuid        TEXT NOT NULL PRIMARY KEY,
     captura_perfil_uuid TEXT NOT NULL
       REFERENCES usuario_empresa_capturado (captura_uuid) ON DELETE CASCADE,
     captura_volcado_en  TEXT,

     tipo_viaje        TEXT NOT NULL CHECK (tipo_viaje IN ${SENTIDOS}),
     origen_direccion  TEXT NOT NULL,
     origen_latitud    TEXT NOT NULL,
     origen_longitud   TEXT NOT NULL,
     destino_direccion TEXT NOT NULL,
     latitud_trabajo   TEXT NOT NULL,
     longitud_trabajo  TEXT NOT NULL,

     -- Espejo de preferencia_persona: dias es jsonb allá, aquí texto con la
     -- lista en el orden de DIAS_SEMANA; al volcar se convierte con json().
     dias TEXT,
     hora TEXT,

     -- La dirección tal cual la entregó Google, sin recortar. Las columnas
     -- reales son varchar(255); si alguna dirección las excede, aquí queda el
     -- original completo para saber qué se perdió.
     captura_origen_direccion_exacta  TEXT NOT NULL,
     captura_destino_direccion_exacta TEXT NOT NULL,

     UNIQUE (captura_perfil_uuid, tipo_viaje)
   ) STRICT`,

  // --- Tramos del conductor: espejo de ruta ---
  // `ruta` no tiene columna de sentido: cuelga de `disponibilidad` y es
  // `disponibilidad.tipo_viaje` el que lo dice. Por eso aquí el sentido lleva
  // prefijo local: no se vuelca a `ruta`, se convierte en la disponibilidad.
  `CREATE TABLE IF NOT EXISTS ruta_capturada (
     captura_uuid        TEXT NOT NULL PRIMARY KEY,
     captura_perfil_uuid TEXT NOT NULL
       REFERENCES usuario_empresa_capturado (captura_uuid) ON DELETE CASCADE,
     captura_tipo_viaje  TEXT NOT NULL CHECK (captura_tipo_viaje IN ${SENTIDOS}),
     captura_volcado_en  TEXT,

     txt_origen       TEXT NOT NULL,
     origen_latitud   TEXT NOT NULL,
     origen_longitud  TEXT NOT NULL,
     txt_destino      TEXT NOT NULL,
     destino_latitud  TEXT NOT NULL,
     destino_longitud TEXT NOT NULL,
     fecha_creacion   TEXT NOT NULL,

     -- ruta no tiene horario: en la base real viven en disponibilidad, que esta
     -- captura no espeja. Quedan para el volcado, que sí los escribe allá.
     captura_dias TEXT,
     captura_hora TEXT,

     captura_origen_direccion_exacta  TEXT NOT NULL,
     captura_destino_direccion_exacta TEXT NOT NULL,

     UNIQUE (captura_perfil_uuid, captura_tipo_viaje)
   ) STRICT`,

  // --- Catálogos sembrados desde el snapshot ---
  `CREATE TABLE IF NOT EXISTS bancos (
     id           INTEGER NOT NULL PRIMARY KEY,
     nombre_corto TEXT    NOT NULL,
     nombre_largo TEXT
   ) STRICT`,

  `CREATE TABLE IF NOT EXISTS tipo_cuenta (
     id          INTEGER NOT NULL PRIMARY KEY,
     nombre      TEXT    NOT NULL,
     descripcion TEXT
   ) STRICT`,

  `CREATE TABLE IF NOT EXISTS empresa (
     id          INTEGER NOT NULL PRIMARY KEY,
     nombre      TEXT    NOT NULL,
     dominio     TEXT    NOT NULL,
     codigo_pais TEXT    NOT NULL
   ) STRICT`,

  `CREATE TABLE IF NOT EXISTS captura_origen_catalogos (
     origen         TEXT NOT NULL,
     fecha_snapshot TEXT NOT NULL
   ) STRICT`,

  `CREATE INDEX IF NOT EXISTS idx_perfil_celular ON usuario_empresa_capturado (celular)`,
  `CREATE INDEX IF NOT EXISTS idx_perfil_rut ON usuario_empresa_capturado (rut)`,
];

/**
 * Aplica el esquema y migra si hace falta. Idempotente: se llama en cada
 * arranque.
 *
 * El orden importa. `CREATE TABLE IF NOT EXISTS` no toca una tabla que ya
 * existe con otra forma, así que crear no basta: después hay que preguntarle a
 * la base en qué versión está y llevarla a la vigente. Sin esto, una versión
 * nueva del código arranca sin quejarse y revienta recién al guardar.
 *
 * @param {object} bd
 * @param {string|null} rutaArchivo para respaldar antes de migrar
 * @returns {string[]} migraciones aplicadas, para informarlas en el arranque
 */
export function aplicarEsquema(bd, rutaArchivo = null) {
  bd.exec("PRAGMA foreign_keys = ON");

  const version = versionRegistrada(bd);
  const esBaseNueva = version === 0;

  crearTablas(bd);

  if (esBaseNueva) {
    bd.prepare(
      "INSERT INTO captura_version_esquema (version, aplicada_en) VALUES (?, ?)",
    ).run(VERSION_ESQUEMA, new Date().toISOString());
    return [];
  }

  return migrar(bd, VERSION_ESQUEMA, () => crearTablas(bd), rutaArchivo);
}

function crearTablas(bd) {
  for (const sentencia of SENTENCIAS_ESQUEMA) {
    bd.exec(sentencia);
  }
}
