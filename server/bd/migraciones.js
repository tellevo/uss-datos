/**
 * Migraciones del esquema local.
 *
 * POR QUE EXISTEN
 *
 * Una instalación acumula la jornada de captura en su archivo SQLite, y ese
 * archivo sobrevive a las actualizaciones del código. `CREATE TABLE IF NOT
 * EXISTS` no toca una tabla que ya existe, así que sin migraciones una versión
 * nueva del código arranca sin quejarse y revienta recién al guardar, con la
 * jornada a medias y alguien esperando enfrente. Ya pasó una vez.
 *
 * COMO SE AGREGA UNA
 *
 * Se suma una entrada a `MIGRACIONES` con el número de versión al que lleva y
 * se sube `VERSION_ESQUEMA` en `esquema.js`. Cada migración recibe la base
 * dentro de una transacción, y se le hace un respaldo del archivo antes.
 */
import fs from "node:fs";

/**
 * Cambio de tipo de columna en SQLite: no hay ALTER COLUMN, así que se
 * reconstruye la tabla. El orden importa - crear la nueva, copiar, botar la
 * vieja, renombrar - y las claves foráneas van desactivadas mientras tanto.
 */
function aTexto(bd, { tabla, coordenadas, direcciones }) {
  const columnas = bd.prepare(`PRAGMA table_info(${tabla})`).all().map((c) => c.name);
  const conservadas = columnas.filter((c) => !c.startsWith("captura_") || c !== "");

  const seleccion = conservadas
    .map((columna) =>
      coordenadas.includes(columna) ? `CAST(${columna} AS TEXT) AS ${columna}` : columna,
    )
    .join(", ");

  // Las direcciones exactas no existían: se rellenan con la dirección que sí
  // había. Es lo más fiel disponible; el original completo ya se perdió al
  // guardarse en una columna acotada.
  const nuevas = Object.entries(direcciones)
    .map(([nueva, origen]) => `${origen} AS ${nueva}`)
    .join(", ");

  bd.exec(`ALTER TABLE ${tabla} RENAME TO ${tabla}_v1`);
  return {
    copiar: (crearNueva) => {
      crearNueva();
      bd.exec(
        `INSERT INTO ${tabla} SELECT ${seleccion}, ${nuevas} FROM ${tabla}_v1`,
      );
      bd.exec(`DROP TABLE ${tabla}_v1`);
    },
  };
}

const MIGRACIONES = [
  {
    version: 2,
    descripcion:
      "coordenadas de REAL a TEXT y columnas de dirección exacta en los dos tramos",
    aplicar(bd, crearTablas) {
      const rutas = aTexto(bd, {
        tabla: "ruta_capturada",
        coordenadas: [
          "origen_latitud",
          "origen_longitud",
          "destino_latitud",
          "destino_longitud",
        ],
        direcciones: {
          captura_origen_direccion_exacta: "txt_origen",
          captura_destino_direccion_exacta: "txt_destino",
        },
      });

      const preferencias = aTexto(bd, {
        tabla: "preferencia_persona_capturada",
        coordenadas: [
          "origen_latitud",
          "origen_longitud",
          "latitud_trabajo",
          "longitud_trabajo",
        ],
        direcciones: {
          captura_origen_direccion_exacta: "origen_direccion",
          captura_destino_direccion_exacta: "destino_direccion",
        },
      });

      // Las dos tablas se recrean con el esquema vigente y luego se rellenan.
      rutas.copiar(crearTablas);
      preferencias.copiar(() => {});
    },
  },

  {
    version: 3,
    descripcion: "días y hora de cada tramo (espejo en preferencia, captura_ en ruta)",
    aplicar(bd) {
      // Columnas nuevas, todas nulables: ADD COLUMN basta y no hay que
      // reconstruir nada. Lo capturado antes queda con horario vacío, que es
      // exactamente lo que había.
      bd.exec("ALTER TABLE preferencia_persona_capturada ADD COLUMN dias TEXT");
      bd.exec("ALTER TABLE preferencia_persona_capturada ADD COLUMN hora TEXT");
      bd.exec("ALTER TABLE ruta_capturada ADD COLUMN captura_dias TEXT");
      bd.exec("ALTER TABLE ruta_capturada ADD COLUMN captura_hora TEXT");
    },
  },
];

/** Versión registrada en la base. `0` si la tabla de versión aún no existe. */
export function versionRegistrada(bd) {
  const tabla = bd
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='captura_version_esquema'")
    .get();
  if (!tabla) return 0;

  const fila = bd.prepare("SELECT MAX(version) AS version FROM captura_version_esquema").get();
  return fila?.version ?? 0;
}

/**
 * Lleva la base hasta `versionObjetivo`.
 *
 * @param {object} bd
 * @param {number} versionObjetivo
 * @param {() => void} crearTablas recrea las tablas con el esquema vigente
 * @param {string|null} rutaArchivo para respaldar antes de tocar nada
 * @returns {string[]} descripción de lo aplicado
 */
export function migrar(bd, versionObjetivo, crearTablas, rutaArchivo) {
  const actual = versionRegistrada(bd);

  if (actual > versionObjetivo) {
    throw new Error(
      `La base de datos está en la versión ${actual} y este código entiende hasta la ` +
        `${versionObjetivo}. Estás corriendo una versión del proyecto más antigua que el ` +
        `archivo: actualiza el código en vez de tocar la base.`,
    );
  }

  const pendientes = MIGRACIONES.filter(
    (m) => m.version > actual && m.version <= versionObjetivo,
  );
  if (pendientes.length === 0) return [];

  respaldar(rutaArchivo, actual);

  const aplicadas = [];
  // Las claves foráneas se desactivan porque reconstruir una tabla implica
  // botarla, y con ellas activas eso arrastraría las filas que la referencian.
  bd.exec("PRAGMA foreign_keys = OFF");
  bd.exec("BEGIN");
  try {
    for (const migracion of pendientes) {
      migracion.aplicar(bd, crearTablas);
      bd.prepare(
        "INSERT INTO captura_version_esquema (version, aplicada_en) VALUES (?, ?)",
      ).run(migracion.version, new Date().toISOString());
      aplicadas.push(`v${migracion.version}: ${migracion.descripcion}`);
    }
    bd.exec("COMMIT");
  } catch (error) {
    bd.exec("ROLLBACK");
    throw error;
  } finally {
    bd.exec("PRAGMA foreign_keys = ON");
  }

  const rotas = bd.prepare("PRAGMA foreign_key_check").all();
  if (rotas.length > 0) {
    throw new Error(
      `La migración dejó ${rotas.length} referencias rotas. El respaldo previo está junto ` +
        `al archivo de base de datos.`,
    );
  }

  return aplicadas;
}

/**
 * Copia el archivo antes de migrarlo. Una jornada de captura vive en un solo
 * archivo y en un solo notebook: si la migración sale mal, tiene que quedar
 * algo a lo que volver.
 */
function respaldar(rutaArchivo, versionActual) {
  if (!rutaArchivo || rutaArchivo === ":memory:" || !fs.existsSync(rutaArchivo)) return;

  const destino = `${rutaArchivo}.v${versionActual}-${new Date()
    .toISOString()
    .replace(/[:.]/g, "-")}`;
  fs.copyFileSync(rutaArchivo, destino);
  console.log(`[captura-perfiles] Respaldo antes de migrar: ${destino}`);
}
