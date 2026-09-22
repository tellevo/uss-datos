import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import { RAIZ } from "./ayudas.js";
import { abrirBaseDeDatos } from "../../server/bd/base.js";
import { versionRegistrada } from "../../server/bd/migraciones.js";

/**
 * Esquema tal como existía en la versión 1: coordenadas REAL y sin las columnas
 * de dirección exacta. Se escribe a mano, no se importa: el punto del test es
 * que el código NUEVO se entienda con un archivo VIEJO, así que la forma vieja
 * tiene que quedar congelada aquí.
 */
const ESQUEMA_V1 = [
  `CREATE TABLE captura_version_esquema (version INTEGER NOT NULL, aplicada_en TEXT NOT NULL) STRICT`,
  `CREATE TABLE usuario_empresa_capturado (
     captura_uuid TEXT NOT NULL PRIMARY KEY, captura_tipo_perfil TEXT NOT NULL,
     captura_instalacion TEXT NOT NULL, captura_fecha TEXT NOT NULL, captura_volcado_en TEXT,
     name TEXT NOT NULL, lastname TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
     rut TEXT, banco_id INTEGER, numero_cuenta TEXT, tipo INTEGER,
     celular INTEGER NOT NULL, codigo_pais TEXT NOT NULL, empresa_id INTEGER NOT NULL,
     es_vigente INTEGER NOT NULL, fecha_creacion TEXT NOT NULL) STRICT`,
  `CREATE TABLE preferencia_persona_capturada (
     captura_uuid TEXT NOT NULL PRIMARY KEY,
     captura_perfil_uuid TEXT NOT NULL REFERENCES usuario_empresa_capturado (captura_uuid) ON DELETE CASCADE,
     captura_volcado_en TEXT,
     tipo_viaje TEXT NOT NULL, origen_direccion TEXT NOT NULL,
     origen_latitud REAL NOT NULL, origen_longitud REAL NOT NULL,
     destino_direccion TEXT NOT NULL, latitud_trabajo REAL NOT NULL, longitud_trabajo REAL NOT NULL,
     UNIQUE (captura_perfil_uuid, tipo_viaje)) STRICT`,
  `CREATE TABLE ruta_capturada (
     captura_uuid TEXT NOT NULL PRIMARY KEY,
     captura_perfil_uuid TEXT NOT NULL REFERENCES usuario_empresa_capturado (captura_uuid) ON DELETE CASCADE,
     captura_tipo_viaje TEXT NOT NULL, captura_volcado_en TEXT,
     txt_origen TEXT NOT NULL, origen_latitud REAL NOT NULL, origen_longitud REAL NOT NULL,
     txt_destino TEXT NOT NULL, destino_latitud REAL NOT NULL, destino_longitud REAL NOT NULL,
     fecha_creacion TEXT NOT NULL,
     UNIQUE (captura_perfil_uuid, captura_tipo_viaje)) STRICT`,
  `CREATE TABLE bancos (id INTEGER NOT NULL PRIMARY KEY, nombre_corto TEXT NOT NULL, nombre_largo TEXT) STRICT`,
  `CREATE TABLE tipo_cuenta (id INTEGER NOT NULL PRIMARY KEY, nombre TEXT NOT NULL, descripcion TEXT) STRICT`,
  `CREATE TABLE empresa (id INTEGER NOT NULL PRIMARY KEY, nombre TEXT NOT NULL, dominio TEXT NOT NULL, codigo_pais TEXT NOT NULL) STRICT`,
  `CREATE TABLE captura_origen_catalogos (origen TEXT NOT NULL, fecha_snapshot TEXT NOT NULL) STRICT`,
];

/** Crea un archivo con el esquema v1 y una jornada dentro. */
function baseV1ConDatos(carpeta, { conDatos = true } = {}) {
  const ruta = path.join(carpeta, "captura.db");
  const bd = new DatabaseSync(ruta);
  for (const sentencia of ESQUEMA_V1) bd.exec(sentencia);
  bd.prepare("INSERT INTO captura_version_esquema (version, aplicada_en) VALUES (1, ?)").run(
    "2026-09-13T00:00:00.000Z",
  );

  if (conDatos) {
    bd.prepare(
      `INSERT INTO usuario_empresa_capturado (
         captura_uuid, captura_tipo_perfil, captura_instalacion, captura_fecha,
         name, lastname, email, rut, banco_id, numero_cuenta, tipo,
         celular, codigo_pais, empresa_id, es_vigente, fecha_creacion)
       VALUES ('u1','conductor','notebook-01','2026-09-13T10:00:00.000Z',
         'Ana','Pérez','ana@uss.cl','12345678-9',7,'00012345',1,
         56912345678,'CL',82,1,'2026-09-13T10:00:00.000Z')`,
    ).run();

    bd.prepare(
      `INSERT INTO ruta_capturada VALUES
        ('r1','u1','IDA',NULL,'Los Leones 220',-33.4265,-70.61,'Moneda 1025',-33.442,-70.654,'2026-09-13T10:00:00.000Z')`,
    ).run();
    bd.prepare(
      `INSERT INTO ruta_capturada VALUES
        ('r2','u1','VUELTA',NULL,'Moneda 1025',-33.442,-70.654,'Los Leones 220',-33.4265,-70.61,'2026-09-13T10:00:00.000Z')`,
    ).run();

    bd.prepare(
      `INSERT INTO usuario_empresa_capturado (
         captura_uuid, captura_tipo_perfil, captura_instalacion, captura_fecha,
         name, lastname, email, celular, codigo_pais, empresa_id, es_vigente, fecha_creacion)
       VALUES ('u2','pasajero','notebook-01','2026-09-13T11:00:00.000Z',
         'Luis','Soto','luis@uss.cl',56987654321,'CL',82,1,'2026-09-13T11:00:00.000Z')`,
    ).run();
    bd.prepare(
      `INSERT INTO preferencia_persona_capturada VALUES
        ('p1','u2',NULL,'IDA','Casa 100',-33.1,-70.2,'Oficina 200',-33.3,-70.4)`,
    ).run();
  }

  bd.close();
  return ruta;
}

function conCarpeta(prueba) {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "migracion-"));
  try {
    prueba(carpeta);
  } finally {
    fs.rmSync(carpeta, { recursive: true, force: true });
  }
}

test("una base v1 se migra a v2 al abrirla, sin perder lo capturado", () => {
  conCarpeta((carpeta) => {
    const ruta = baseV1ConDatos(carpeta);
    const bd = abrirBaseDeDatos({ rutaBd: ruta, raiz: RAIZ });

    assert.equal(versionRegistrada(bd), 2);
    assert.equal(bd.prepare("SELECT COUNT(*) AS n FROM usuario_empresa_capturado").get().n, 2);
    assert.equal(bd.prepare("SELECT COUNT(*) AS n FROM ruta_capturada").get().n, 2);
    assert.equal(bd.prepare("SELECT COUNT(*) AS n FROM preferencia_persona_capturada").get().n, 1);

    bd.close();
  });
});

test("las coordenadas quedan como texto tras migrar", () => {
  conCarpeta((carpeta) => {
    const bd = abrirBaseDeDatos({ rutaBd: baseV1ConDatos(carpeta), raiz: RAIZ });

    const ruta = bd.prepare("SELECT * FROM ruta_capturada WHERE captura_uuid = 'r1'").get();
    assert.equal(typeof ruta.origen_latitud, "string");
    assert.equal(ruta.origen_latitud, "-33.4265");

    const preferencia = bd
      .prepare("SELECT * FROM preferencia_persona_capturada WHERE captura_uuid = 'p1'")
      .get();
    assert.equal(typeof preferencia.latitud_trabajo, "string");
    assert.equal(preferencia.latitud_trabajo, "-33.3");

    bd.close();
  });
});

test("las direcciones exactas se rellenan con la dirección que había", () => {
  conCarpeta((carpeta) => {
    const bd = abrirBaseDeDatos({ rutaBd: baseV1ConDatos(carpeta), raiz: RAIZ });

    const ruta = bd.prepare("SELECT * FROM ruta_capturada WHERE captura_uuid = 'r1'").get();
    assert.equal(ruta.captura_origen_direccion_exacta, "Los Leones 220");
    assert.equal(ruta.captura_destino_direccion_exacta, "Moneda 1025");

    const preferencia = bd
      .prepare("SELECT * FROM preferencia_persona_capturada WHERE captura_uuid = 'p1'")
      .get();
    assert.equal(preferencia.captura_origen_direccion_exacta, "Casa 100");

    bd.close();
  });
});

test("el vínculo entre perfil y tramos sobrevive a la reconstrucción de tablas", () => {
  conCarpeta((carpeta) => {
    const bd = abrirBaseDeDatos({ rutaBd: baseV1ConDatos(carpeta), raiz: RAIZ });

    const tramos = bd
      .prepare("SELECT captura_tipo_viaje FROM ruta_capturada WHERE captura_perfil_uuid = 'u1'")
      .all();
    assert.deepEqual(tramos.map((t) => t.captura_tipo_viaje).sort(), ["IDA", "VUELTA"]);
    assert.deepEqual(bd.prepare("PRAGMA foreign_key_check").all(), []);

    bd.close();
  });
});

test("se deja un respaldo del archivo antes de migrarlo", () => {
  conCarpeta((carpeta) => {
    abrirBaseDeDatos({ rutaBd: baseV1ConDatos(carpeta), raiz: RAIZ }).close();

    const respaldos = fs.readdirSync(carpeta).filter((f) => f.includes(".v1-"));
    assert.equal(respaldos.length, 1, "debe quedar exactamente un respaldo");

    // Y el respaldo tiene que ser la base VIEJA, utilizable.
    const viejo = new DatabaseSync(path.join(carpeta, respaldos[0]));
    assert.equal(versionRegistrada(viejo), 1);
    assert.equal(viejo.prepare("SELECT COUNT(*) AS n FROM usuario_empresa_capturado").get().n, 2);
    viejo.close();
  });
});

test("migrar es idempotente: abrir dos veces no vuelve a migrar", () => {
  conCarpeta((carpeta) => {
    const ruta = baseV1ConDatos(carpeta);
    abrirBaseDeDatos({ rutaBd: ruta, raiz: RAIZ }).close();
    const respaldosTrasLaPrimera = fs.readdirSync(carpeta).filter((f) => f.includes(".v1-")).length;

    const bd = abrirBaseDeDatos({ rutaBd: ruta, raiz: RAIZ });
    assert.equal(versionRegistrada(bd), 2);
    assert.equal(
      fs.readdirSync(carpeta).filter((f) => f.includes(".v1-")).length,
      respaldosTrasLaPrimera,
      "la segunda apertura no debe respaldar ni migrar de nuevo",
    );
    bd.close();
  });
});

test("una base v1 vacía también se migra", () => {
  conCarpeta((carpeta) => {
    const bd = abrirBaseDeDatos({
      rutaBd: baseV1ConDatos(carpeta, { conDatos: false }),
      raiz: RAIZ,
    });

    assert.equal(versionRegistrada(bd), 2);
    const columnas = bd.prepare("PRAGMA table_info(ruta_capturada)").all().map((c) => c.name);
    assert.ok(columnas.includes("captura_origen_direccion_exacta"));
    bd.close();
  });
});

test("una base más nueva que el código se rechaza con un mensaje claro", () => {
  conCarpeta((carpeta) => {
    const ruta = baseV1ConDatos(carpeta, { conDatos: false });
    const bd = new DatabaseSync(ruta);
    bd.prepare("INSERT INTO captura_version_esquema (version, aplicada_en) VALUES (99, ?)").run(
      new Date().toISOString(),
    );
    bd.close();

    assert.throws(
      () => abrirBaseDeDatos({ rutaBd: ruta, raiz: RAIZ }),
      /versión 99.*hasta la 2|actualiza el código/s,
    );
  });
});

test("una base nueva no deja respaldo ni reporta migraciones", () => {
  conCarpeta((carpeta) => {
    const bd = abrirBaseDeDatos({ rutaBd: path.join(carpeta, "nueva.db"), raiz: RAIZ });

    assert.equal(versionRegistrada(bd), 2);
    assert.deepEqual(fs.readdirSync(carpeta).filter((f) => f.includes(".v")), []);
    bd.close();
  });
});
