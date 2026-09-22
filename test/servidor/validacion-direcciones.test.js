import test from "node:test";
import assert from "node:assert/strict";

import { validarTramos, validarDireccion } from "../../compartido/validacion-direcciones.js";
import { proponerVuelta, invertirTramo, tramoVacio } from "../../compartido/tramos.js";
import { direccion, tramosValidos } from "./ayudas.js";

const campos = (errores) => errores.map((e) => e.campo);

test("los dos tramos completos no tienen errores", () => {
  assert.deepEqual(validarTramos(tramosValidos()), []);
});

test("una dirección sin texto es obligatoria", () => {
  const errores = validarDireccion(null, "ida_origen");
  assert.deepEqual(campos(errores), ["ida_origen"]);
  assert.match(errores[0].mensaje, /obligatoria/);
});

test("texto sin coordenada: se escribió pero nunca se eligió de las sugerencias", () => {
  const errores = validarDireccion({ direccion: "Moneda 1025" }, "ida_destino");
  assert.match(errores[0].mensaje, /sugerencias de Google/);
});

test("dirección sin numeración: bloqueo duro", () => {
  const errores = validarDireccion(
    direccion("Avenida Providencia, Santiago", { numeracion: false }),
    "vuelta_destino",
  );
  assert.equal(errores.length, 1);
  assert.match(errores[0].mensaje, /no tiene numeración/);
});

test("la IDA completa y la VUELTA sin numeración da un solo error, en la vuelta", () => {
  const tramos = tramosValidos();
  tramos.VUELTA.destino = direccion("Avenida Providencia, Santiago", { numeracion: false });

  const errores = validarTramos(tramos);
  assert.equal(errores.length, 1);
  assert.equal(errores[0].campo, "vuelta_destino");
});

test("las cuatro direcciones se exigen por igual", () => {
  assert.deepEqual(campos(validarTramos({})).sort(), [
    "ida_destino", "ida_origen", "vuelta_destino", "vuelta_origen",
  ]);
});

test("las coordenadas son cadenas: se guarda lo exacto que dio Google", () => {
  const errores = validarDireccion(
    {
      direccion: "Moneda 1025",
      latitud: "-33.44189659999999",
      longitud: "-70.6536934",
      tieneNumeracion: true,
    },
    "ida_origen",
  );
  assert.deepEqual(errores, []);
});

test("una cadena que no contiene un número no sirve como coordenada", () => {
  for (const latitud of ["", "   ", "por ahí", null, undefined]) {
    const errores = validarDireccion(
      { direccion: "Moneda 1025", latitud, longitud: "-70.6", tieneNumeracion: true },
      "ida_origen",
    );
    assert.match(errores[0].mensaje, /sugerencias de Google/, `latitud: ${latitud}`);
  }
});

test("un número suelto también se acepta, para clientes que no pasan por la interfaz", () => {
  const errores = validarDireccion(
    { direccion: "Moneda 1025", latitud: -33.44, longitud: -70.65, tieneNumeracion: true },
    "ida_origen",
  );
  assert.deepEqual(errores, []);
});

// --- Herencia cruzada IDA -> VUELTA (BUG-016) ---

test("la vuelta se propone invertida: origen B, destino A", () => {
  const A = direccion("Casa 100");
  const B = direccion("Oficina 200");

  const vuelta = proponerVuelta({ origen: A, destino: B }, { origen: null, destino: null });

  assert.equal(vuelta.origen.direccion, "Oficina 200");
  assert.equal(vuelta.destino.direccion, "Casa 100");
});

test("la herencia NO es campo a campo: origen no hereda origen", () => {
  const A = direccion("Casa 100");
  const B = direccion("Oficina 200");

  const vuelta = proponerVuelta({ origen: A, destino: B }, null);

  assert.notEqual(
    vuelta.origen.direccion,
    A.direccion,
    "sería el defecto de BUG-016: la vuelta ofreciendo la ida otra vez",
  );
});

test("una vuelta ya completada no se pisa", () => {
  const ida = { origen: direccion("Casa 100"), destino: direccion("Oficina 200") };
  const propia = { origen: direccion("Gimnasio 300"), destino: direccion("Casa 100") };

  assert.deepEqual(proponerVuelta(ida, propia), propia);
});

test("una vuelta a medio completar tampoco se pisa", () => {
  const ida = { origen: direccion("Casa 100"), destino: direccion("Oficina 200") };
  const aMedias = { origen: direccion("Gimnasio 300"), destino: null };

  assert.deepEqual(proponerVuelta(ida, aMedias), aMedias);
});

test("sin ida no hay nada que proponer", () => {
  const vacia = { origen: null, destino: null };
  assert.ok(tramoVacio(proponerVuelta(vacia, vacia)));
});

test("proponerVuelta es pura: no muta la ida", () => {
  const ida = { origen: direccion("Casa 100"), destino: direccion("Oficina 200") };
  const copia = JSON.parse(JSON.stringify(ida));

  proponerVuelta(ida, { origen: null, destino: null });

  assert.deepEqual(ida, copia);
});

test("invertirTramo cruza los extremos", () => {
  const A = direccion("Casa 100");
  const B = direccion("Oficina 200");

  const invertido = invertirTramo({ origen: A, destino: B });

  assert.equal(invertido.origen.direccion, "Oficina 200");
  assert.equal(invertido.destino.direccion, "Casa 100");
});

test("invertirTramo con un solo extremo deja el otro nulo", () => {
  const invertido = invertirTramo({ origen: null, destino: direccion("Oficina 200") });

  assert.equal(invertido.origen.direccion, "Oficina 200");
  assert.equal(invertido.destino, null);
});

test("invertir dos veces devuelve el tramo original", () => {
  const tramo = { origen: direccion("Casa 100"), destino: direccion("Oficina 200") };

  assert.deepEqual(invertirTramo(invertirTramo(tramo)), tramo);
});
