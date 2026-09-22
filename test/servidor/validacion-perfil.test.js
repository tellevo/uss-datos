import test from "node:test";
import assert from "node:assert/strict";

import { validarPerfil, resolverNumeroCuenta } from "../../compartido/validacion-perfil.js";
import { perfilConductor, perfilPasajero } from "./ayudas.js";

const campos = (errores) => errores.map((e) => e.campo);
const mensajeDe = (errores, campo) => errores.find((e) => e.campo === campo)?.mensaje;

test("un conductor completo no tiene errores", () => {
  assert.deepEqual(validarPerfil(perfilConductor(), "conductor"), []);
});

test("un pasajero completo no tiene errores", () => {
  assert.deepEqual(validarPerfil(perfilPasajero(), "pasajero"), []);
});

test("al pasajero no se le exigen datos bancarios", () => {
  const errores = validarPerfil(perfilPasajero(), "pasajero");
  assert.equal(campos(errores).length, 0);
});

test("nombre vacío y nombre de una letra", () => {
  assert.equal(
    mensajeDe(validarPerfil(perfilConductor({ nombre: "" }), "conductor"), "nombre"),
    "El nombre es obligatorio.",
  );
  assert.equal(
    mensajeDe(validarPerfil(perfilConductor({ nombre: "A" }), "conductor"), "nombre"),
    "El nombre debe tener al menos 2 caracteres.",
  );
});

test("apellido vacío y apellido de una letra", () => {
  assert.equal(
    mensajeDe(validarPerfil(perfilConductor({ apellido: "" }), "conductor"), "apellido"),
    "El apellido es obligatorio.",
  );
  assert.equal(
    mensajeDe(validarPerfil(perfilConductor({ apellido: "B" }), "conductor"), "apellido"),
    "El apellido debe tener al menos 2 caracteres.",
  );
});

test("celular: obligatorio, solo números, 9 dígitos y empieza con 9", () => {
  const caso = (celular) =>
    mensajeDe(validarPerfil(perfilConductor({ celular }), "conductor"), "celular");

  assert.equal(caso(""), "El número de celular es obligatorio.");
  assert.equal(caso("9123a5678"), "El celular debe contener solo números.");
  assert.equal(caso("91234567"), "El celular debe tener exactamente 9 dígitos.");
  assert.equal(caso("812345678"), "El celular debe comenzar con 9.");
  assert.equal(caso("912345678"), undefined);
});

test("RUT: opcional, pero lleno exige su forma", () => {
  const caso = (rut) => mensajeDe(validarPerfil(perfilConductor({ rut }), "conductor"), "rut");

  assert.equal(caso(""), undefined, "el RUT ya no es obligatorio");
  assert.equal(caso("12.345.678-9"), "Ingrese un rut válido sin puntos y con guión.");
  assert.equal(caso("123456789"), "Ingrese un rut válido sin puntos y con guión.");
  assert.equal(caso("12345678-9"), undefined);
  assert.equal(caso("12345678-k"), undefined, "el dígito verificador k es válido");
  assert.equal(caso("12345678-K"), undefined, "la K mayúscula también");
});

test("email obligatorio y con forma de correo", () => {
  const caso = (email) =>
    mensajeDe(validarPerfil(perfilConductor({ email }), "conductor"), "email");

  assert.equal(caso(""), "El email es obligatorio.");
  assert.equal(caso("no-es-un-email"), "Ingrese un email válido.");
  assert.equal(caso("ana@tellevoapp.cl"), undefined);
});

test("la empresa sigue siendo obligatoria", () => {
  assert.equal(
    mensajeDe(validarPerfil(perfilConductor({ empresa_id: "" }), "conductor"), "empresa_id"),
    "Seleccione una empresa.",
  );
});

test("número de cuenta: opcional, pero lleno exige solo dígitos", () => {
  const caso = (numero_cuenta) =>
    mensajeDe(
      validarPerfil(perfilConductor({ numero_cuenta }), "conductor"),
      "numero_cuenta",
    );

  assert.equal(caso(""), undefined, "el número de cuenta ya no es obligatorio");
  assert.equal(caso("12-34"), "Ingrese solo números en el campo.");
  assert.equal(caso("00012345"), undefined);
});

test("un conductor sin ningún dato bancario es válido", () => {
  const sinBanco = perfilConductor({
    rut: "",
    banco_id: "",
    tipo_cuenta: "",
    numero_cuenta: "",
  });

  assert.deepEqual(validarPerfil(sinBanco, "conductor"), []);
});

test("los datos bancarios se validan campo por campo: lo que está lleno, se revisa", () => {
  // RUT bien, cuenta mal: solo esa queja.
  const errores = validarPerfil(
    perfilConductor({ rut: "12345678-9", numero_cuenta: "12-34" }),
    "conductor",
  );
  assert.deepEqual(campos(errores), ["numero_cuenta"]);
});

test("varios campos inválidos a la vez producen varios errores", () => {
  const errores = validarPerfil(
    perfilConductor({ nombre: "", celular: "12345678" }),
    "conductor",
  );

  assert.deepEqual(campos(errores).sort(), ["celular", "nombre"]);
});

test("Cuenta RUT: Banco Estado + Cuenta Rut derivan el número del RUT", () => {
  assert.equal(
    resolverNumeroCuenta({ banco_id: 1, tipo_cuenta: 3, rut: "12345678-9", numero_cuenta: "999" }),
    "12345678",
  );
});

test("Cuenta RUT: un RUT sin guion también se limpia", () => {
  assert.equal(
    resolverNumeroCuenta({ banco_id: 1, tipo_cuenta: 3, rut: "12.345.678", numero_cuenta: "" }),
    "12345678",
  );
});

test("Cuenta RUT: otro banco no dispara la regla", () => {
  assert.equal(
    resolverNumeroCuenta({ banco_id: 2, tipo_cuenta: 3, rut: "12345678-9", numero_cuenta: "555" }),
    "555",
  );
});

test("Cuenta RUT: Banco Estado con otro tipo de cuenta no dispara la regla", () => {
  assert.equal(
    resolverNumeroCuenta({ banco_id: 1, tipo_cuenta: 1, rut: "12345678-9", numero_cuenta: "555" }),
    "555",
  );
});
