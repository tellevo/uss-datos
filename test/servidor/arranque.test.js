import test from "node:test";
import assert from "node:assert/strict";

import { verificarVersionNode, verificarClaveMaps } from "../../server/arranque.js";
import { VARIABLE_CLAVE_MAPS, leerConfiguracion } from "../../server/configuracion.js";

test("Node 20 no alcanza y el mensaje nombra la versión requerida", () => {
  const resultado = verificarVersionNode("20.11.0");
  assert.equal(resultado.ok, false);
  assert.match(resultado.mensaje, /22\.5/);
  assert.match(resultado.mensaje, /node:sqlite/);
});

test("Node 22.5 es exactamente el mínimo y pasa", () => {
  assert.equal(verificarVersionNode("22.5.0").ok, true);
});

test("Node 24 pasa", () => {
  assert.equal(verificarVersionNode("24.16.0").ok, true);
});

test("sin clave de Maps el aviso nombra la variable", () => {
  const resultado = verificarClaveMaps(null);
  assert.equal(resultado.ok, false);
  assert.match(resultado.mensaje, new RegExp(VARIABLE_CLAVE_MAPS));
});

test("con clave de Maps no hay aviso", () => {
  assert.equal(verificarClaveMaps("una-clave").ok, true);
});

test("por defecto se escucha solo en local", () => {
  assert.equal(leerConfiguracion({}).host, "127.0.0.1");
});

test("la configuración se puede abrir a la red explícitamente", () => {
  assert.equal(leerConfiguracion({ CAPTURA_HOST: "0.0.0.0" }).host, "0.0.0.0");
});

test("la empresa por defecto es Universidad San Sebastián", () => {
  assert.equal(leerConfiguracion({}).empresaPorDefecto, 82);
});

test("la empresa por defecto se puede cambiar por configuración", () => {
  assert.equal(
    leerConfiguracion({ CAPTURA_EMPRESA_POR_DEFECTO: "30" }).empresaPorDefecto,
    30,
  );
});

test("una empresa por defecto no numérica cae en la de siempre", () => {
  assert.equal(leerConfiguracion({ CAPTURA_EMPRESA_POR_DEFECTO: "ninguna" }).empresaPorDefecto, 82);
});
