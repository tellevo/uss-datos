/**
 * Siembra y lectura de los catálogos.
 *
 * Los catálogos son un SNAPSHOT con fecha, no una consulta a la base real: es
 * la única forma compatible con que el proyecto funcione sin acceso a
 * `tellevoappdb`. La consecuencia de diseño importante es que lo que se guarda
 * en cada perfil es el IDENTIFICADOR, nunca el nombre; guardar "Banco Estado"
 * como texto obligaría a re-mapear al volcar y a adivinar ante cualquier
 * diferencia de tildes o mayúsculas.
 */
import fs from "node:fs";
import path from "node:path";

/** Identificadores que dispara la regla de auto-completado de Cuenta RUT. */
export const BANCO_ESTADO_ID = 1;
export const TIPO_CUENTA_RUT_ID = 3;

export function leerSnapshot(raiz) {
  const ruta = path.join(raiz, "datos", "catalogos.json");
  return JSON.parse(fs.readFileSync(ruta, "utf8"));
}

/**
 * Carga el snapshot en las tablas de catálogo. Idempotente: reemplaza filas por
 * id, así que arrancar dos veces no duplica nada.
 */
export function sembrarCatalogos(bd, raiz, snapshot = leerSnapshot(raiz)) {
  const insertarBanco = bd.prepare(
    "INSERT OR REPLACE INTO bancos (id, nombre_corto, nombre_largo) VALUES (?, ?, ?)",
  );
  for (const banco of snapshot.bancos) {
    insertarBanco.run(banco.id, banco.nombre_corto, banco.nombre_largo ?? null);
  }

  const insertarTipo = bd.prepare(
    "INSERT OR REPLACE INTO tipo_cuenta (id, nombre, descripcion) VALUES (?, ?, ?)",
  );
  for (const tipo of snapshot.tipo_cuenta) {
    insertarTipo.run(tipo.id, tipo.nombre, tipo.descripcion ?? null);
  }

  const insertarEmpresa = bd.prepare(
    "INSERT OR REPLACE INTO empresa (id, nombre, dominio, codigo_pais) VALUES (?, ?, ?, ?)",
  );
  for (const empresa of snapshot.empresas) {
    insertarEmpresa.run(
      empresa.id,
      empresa.nombre,
      empresa.dominio,
      empresa.codigo_pais,
    );
  }

  bd.exec("DELETE FROM captura_origen_catalogos");
  bd.prepare(
    "INSERT INTO captura_origen_catalogos (origen, fecha_snapshot) VALUES (?, ?)",
  ).run(snapshot.origen, snapshot.fecha_snapshot);
}

export function obtenerCatalogos(bd) {
  const origen = bd
    .prepare("SELECT origen, fecha_snapshot FROM captura_origen_catalogos LIMIT 1")
    .get();

  return {
    bancos: bd
      .prepare("SELECT id, nombre_corto, nombre_largo FROM bancos ORDER BY nombre_largo")
      .all(),
    tiposCuenta: bd
      .prepare("SELECT id, nombre, descripcion FROM tipo_cuenta ORDER BY id")
      .all(),
    empresas: bd.prepare("SELECT id, nombre, dominio FROM empresa ORDER BY nombre").all(),
    snapshot: {
      origen: origen?.origen ?? null,
      fecha: origen?.fecha_snapshot ?? null,
    },
  };
}

/**
 * Tablas de catálogo consultables por nombre. La lista existe para que el
 * nombre de tabla que llega desde arriba nunca se interpole sin filtrar: un
 * identificador de tabla no se puede parametrizar en SQL, así que se restringe
 * por lista blanca en vez de confiar en quien llama.
 */
const TABLAS_CATALOGO = {
  bancos: "SELECT 1 FROM bancos WHERE id = ?",
  tipo_cuenta: "SELECT 1 FROM tipo_cuenta WHERE id = ?",
  empresa: "SELECT 1 FROM empresa WHERE id = ?",
};

/** `true` si el id existe en la tabla de catálogo indicada. */
export function existeEnCatalogo(bd, tabla, id) {
  const consulta = TABLAS_CATALOGO[tabla];
  if (!consulta) throw new Error(`Tabla de catálogo desconocida: ${tabla}`);
  if (id === null || id === undefined || Number.isNaN(Number(id))) return false;
  return Boolean(bd.prepare(consulta).get(Number(id)));
}
