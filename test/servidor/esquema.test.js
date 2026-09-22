import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { baseDePrueba, RAIZ, perfilConductor, tramosValidos } from "./ayudas.js";
import { abrirBaseDeDatos } from "../../server/bd/base.js";
import { altaDePerfil } from "../../server/alta-perfil.js";
import { leerSnapshot } from "../../server/bd/catalogos.js";

const columnas = (bd, tabla) =>
  bd.prepare(`PRAGMA table_info(${tabla})`).all().map((c) => c.name);

test("el perfil espeja las columnas físicas de usuario_empresa", () => {
  const bd = baseDePrueba();
  const nombres = columnas(bd, "usuario_empresa_capturado");

  // Nombres FISICOS: la entidad JPA dice numeroCuenta, PostgreSQL dice numero_cuenta.
  for (const esperada of [
    "name", "lastname", "email", "rut", "banco_id", "numero_cuenta",
    "tipo", "celular", "codigo_pais", "empresa_id", "es_vigente", "fecha_creacion",
  ]) {
    assert.ok(nombres.includes(esperada), `falta la columna espejo ${esperada}`);
  }

  assert.ok(!nombres.includes("numeroCuenta"), "no debe usar el nombre de la anotación JPA");
  assert.ok(!nombres.includes("id"), "el id lo asigna la base de destino, no la captura");
  assert.ok(!nombres.includes("photo_url"), "la foto está fuera de alcance");
});

test("los tramos del pasajero espejan preferencia_persona", () => {
  const nombres = columnas(baseDePrueba(), "preferencia_persona_capturada");
  for (const esperada of [
    "tipo_viaje", "origen_direccion", "origen_latitud", "origen_longitud",
    "destino_direccion", "latitud_trabajo", "longitud_trabajo",
  ]) {
    assert.ok(nombres.includes(esperada), `falta la columna espejo ${esperada}`);
  }
});

test("los tramos del conductor espejan ruta, con el sentido como columna local", () => {
  const nombres = columnas(baseDePrueba(), "ruta_capturada");
  for (const esperada of [
    "txt_origen", "origen_latitud", "origen_longitud",
    "txt_destino", "destino_latitud", "destino_longitud", "fecha_creacion",
  ]) {
    assert.ok(nombres.includes(esperada), `falta la columna espejo ${esperada}`);
  }

  // `ruta` no tiene columna de sentido: vive en disponibilidad.tipo_viaje.
  assert.ok(nombres.includes("captura_tipo_viaje"));
  assert.ok(!nombres.includes("tipo_viaje"));
});

test("toda columna que no se vuelca lleva el prefijo captura_", () => {
  const bd = baseDePrueba();
  const espejo = {
    usuario_empresa_capturado: new Set([
      "name", "lastname", "email", "rut", "banco_id", "numero_cuenta", "tipo",
      "celular", "codigo_pais", "empresa_id", "es_vigente", "fecha_creacion",
    ]),
    preferencia_persona_capturada: new Set([
      "tipo_viaje", "origen_direccion", "origen_latitud", "origen_longitud",
      "destino_direccion", "latitud_trabajo", "longitud_trabajo",
    ]),
    ruta_capturada: new Set([
      "txt_origen", "origen_latitud", "origen_longitud", "txt_destino",
      "destino_latitud", "destino_longitud", "fecha_creacion",
    ]),
  };

  for (const [tabla, esperadas] of Object.entries(espejo)) {
    for (const nombre of columnas(bd, tabla)) {
      const esEspejo = esperadas.has(nombre);
      assert.ok(
        esEspejo || nombre.startsWith("captura_"),
        `${tabla}.${nombre} no es espejo ni lleva prefijo captura_`,
      );
    }
  }
});

test("el email es único en la instalación", () => {
  const bd = baseDePrueba();
  const indices = bd.prepare("PRAGMA index_list(usuario_empresa_capturado)").all();
  const unicos = indices.filter((i) => i.unique === 1);

  const columnasUnicas = unicos.flatMap((indice) =>
    bd.prepare(`PRAGMA index_info(${JSON.stringify(indice.name)})`).all().map((c) => c.name),
  );

  assert.ok(columnasUnicas.includes("email"));
});

test("el esquema es STRICT: un texto donde va un entero se rechaza", () => {
  const bd = baseDePrueba();
  assert.throws(() =>
    bd
      .prepare(
        `INSERT INTO usuario_empresa_capturado (
           captura_uuid, captura_tipo_perfil, captura_instalacion, captura_fecha,
           name, lastname, email, celular, codigo_pais, empresa_id, es_vigente, fecha_creacion
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run("u", "conductor", "i", "hoy", "A", "B", "a@b.cl", "no-es-numero", "CL", 1, 1, "hoy"),
  );
});

test("arrancar dos veces no duplica catálogos ni pierde lo capturado", () => {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "captura-"));
  const rutaBd = path.join(carpeta, "captura.db");
  const configuracion = { rutaBd, raiz: RAIZ };

  const primera = abrirBaseDeDatos(configuracion);
  const alta = altaDePerfil(
    primera,
    { tipoPerfil: "conductor", perfil: perfilConductor(), tramos: tramosValidos() },
    "prueba",
  );
  assert.equal(alta.ok, true);
  const bancosPrimera = primera.prepare("SELECT COUNT(*) AS n FROM bancos").get().n;
  primera.close();

  const segunda = abrirBaseDeDatos(configuracion);
  assert.equal(segunda.prepare("SELECT COUNT(*) AS n FROM bancos").get().n, bancosPrimera);
  assert.equal(
    segunda.prepare("SELECT COUNT(*) AS n FROM usuario_empresa_capturado").get().n,
    1,
  );
  assert.equal(
    segunda.prepare("SELECT COUNT(*) AS n FROM captura_version_esquema").get().n,
    1,
  );
  segunda.close();

  fs.rmSync(carpeta, { recursive: true, force: true });
});

test("el snapshot de catálogos trae los identificadores reales", () => {
  const bd = baseDePrueba();
  const snapshot = leerSnapshot(RAIZ);

  assert.ok(snapshot.fecha_snapshot, "el snapshot debe declarar su fecha");
  assert.ok(snapshot.origen, "el snapshot debe declarar su origen");

  assert.equal(bd.prepare("SELECT nombre_corto FROM bancos WHERE id = 1").get().nombre_corto, "ESTADO");
  assert.equal(bd.prepare("SELECT nombre FROM tipo_cuenta WHERE id = 3").get().nombre, "Cuenta Rut");
});
