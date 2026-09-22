#!/usr/bin/env node
/**
 * Consultas de SOLO LECTURA contra la base SQLite de captura.
 *
 * Pensado para agentes y para el operador: la protección no está en el prompt
 * sino en cómo se abre la base y en qué se le permite pasar.
 *
 * Uso:
 *   node consultar.mjs "<SELECT ...>"
 *   node consultar.mjs --tablas
 *   node consultar.mjs --esquema <tabla>
 *   node consultar.mjs --json "<SELECT ...>"
 *   node consultar.mjs --bd datos/otra.db "SELECT ..."
 *
 * La base por defecto es `datos/captura.db`, igual que `server/configuracion.js`
 * (y respeta CAPTURA_DB_PATH). Se abre en modo readOnly: un archivo que no
 * existe da error, nunca se crea una base vacía por accidente.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const RAIZ = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
);

// Palabras que jamás pueden aparecer fuera de un literal. Con \b para no
// rechazar columnas como `created_at` por contener "delete".
const PROHIBIDAS = [
  "INSERT", "UPDATE", "DELETE", "DROP", "ALTER", "CREATE", "REPLACE",
  "ATTACH", "DETACH", "PRAGMA", "VACUUM", "REINDEX", "ANALYZE",
  "GRANT", "REVOKE",
];

/** Quita literales '...' y "..." (con escape doblado) para inspeccionar el resto. */
function sinLiterales(sql) {
  let fuera = "";
  let comilla = null;

  for (let i = 0; i < sql.length; i++) {
    const c = sql[i];
    if (comilla) {
      if (c === comilla) {
        if (sql[i + 1] === comilla) i++; // '' o "" escapado: sigue el literal
        else comilla = null;
      }
    } else if (c === "'" || c === '"') {
      comilla = c;
    } else {
      fuera += c;
    }
  }
  return fuera;
}

/**
 * Acepta solo una sentencia SELECT (o WITH ... SELECT). Cualquier otra cosa se
 * rechaza aquí; de resultar poco estricta, `readOnly` y `query_only` son las
 * dos guardas siguientes.
 */
function exigirSelect(entrada) {
  const sql = entrada.trim().replace(/;+\s*$/, "");
  const resto = sinLiterales(sql);

  if (resto.includes(";")) {
    throw new Error("una sola sentencia por consulta");
  }

  const primera = (resto.match(/^\s*(\w+)/) || [])[1]?.toUpperCase();
  if (primera !== "SELECT" && primera !== "WITH") {
    throw new Error(`solo SELECT (recibido: ${primera || "vacío"})`);
  }
  if (primera === "WITH") {
    // WITH ... DELETE/UPDATE existe en SQLite; el verbo real va tras el cierre.
    const trasCte = resto.match(/\)\s*(\w+)/);
    const verbo = trasCte?.[1]?.toUpperCase();
    if (verbo && verbo !== "SELECT") {
      throw new Error(`solo SELECT (WITH ... ${verbo})`);
    }
  }
  for (const palabra of PROHIBIDAS) {
    if (new RegExp(`\\b${palabra}\\b`, "i").test(resto)) {
      throw new Error(`solo SELECT (encontrado: ${palabra})`);
    }
  }
  return sql;
}

function abrirSoloLectura(rutaBd) {
  const ruta = path.isAbsolute(rutaBd) ? rutaBd : path.join(RAIZ, rutaBd);
  if (!fs.existsSync(ruta)) {
    throw new Error(`no existe la base: ${ruta} (no se crea una nueva)`);
  }
  const bd = new DatabaseSync(ruta, { readOnly: true });
  bd.exec("PRAGMA query_only = ON"); // guarda extra por si la primera falla
  return bd;
}

const ANCHO = 60;

function acotar(texto) {
  return texto.length > ANCHO ? texto.slice(0, ANCHO - 1) + "…" : texto;
}

function imprimirTabla(columnas, filas) {
  const celdas = filas.map((fila) =>
    columnas.map((c) => (fila[c] === null ? "NULL" : String(fila[c]))),
  );
  const anchos = columnas.map((c, i) =>
    Math.max(c.length, ...celdas.map((f) => f[i].length), 3),
  );

  const linea = (vals) =>
    vals.map((v, i) => acotar(v).padEnd(anchos[i])).join(" | ");

  console.log(linea(columnas));
  console.log(anchos.map((a) => "-".repeat(Math.min(a, ANCHO))).join("-+-"));
  for (const f of celdas) console.log(linea(f));
}

function main() {
  const args = process.argv.slice(2);
  let json = false;
  let rutaBd = process.env.CAPTURA_DB_PATH || "datos/captura.db";
  const posicionales = [];

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--json") json = true;
    else if (args[i] === "--bd") rutaBd = args[++i] ?? "";
    else posicionales.push(args[i]);
  }

  const bd = abrirSoloLectura(rutaBd);
  const modo = posicionales[0];
  let sql, parametros = [];

  if (modo === "--tablas") {
    sql = `SELECT name AS tabla
           FROM sqlite_master
           WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
           ORDER BY name`;
  } else if (modo === "--esquema") {
    if (!posicionales[1]) throw new Error("--esquema necesita el nombre de tabla");
    sql = `SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?`;
    parametros = [posicionales[1]];
  } else {
    sql = exigirSelect(posicionales[0] || "");
  }

  const filas = bd.prepare(sql).all(...parametros);

  if (json) {
    console.log(JSON.stringify(filas, null, 2));
    return;
  }
  if (modo === "--esquema") {
    console.log(filas[0] ? filas[0].sql : `(no existe la tabla: ${posicionales[1]})`);
    return;
  }
  if (filas.length === 0) return; // sin filas: silencio, exit 0

  const columnas =
    modo === "--tablas"
      ? ["tabla"]
      : Object.keys(filas[0]).map(String);
  if (modo === "--tablas") {
    for (const f of filas) {
      f.tabla += ` (${bd.prepare(`SELECT COUNT(*) AS n FROM "${f.tabla}"`).get().n} filas)`;
    }
  }
  imprimirTabla(columnas, filas);
}

try {
  main();
} catch (error) {
  console.error(`consultar-captura: ${error.message}`);
  process.exit(1);
}
