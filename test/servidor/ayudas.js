import path from "node:path";
import { fileURLToPath } from "node:url";

import { abrirBaseEnMemoria } from "../../server/bd/base.js";

export const RAIZ = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

export const baseDePrueba = () => abrirBaseEnMemoria(RAIZ);

/**
 * Una dirección tal como la manda el navegador: coordenadas en texto, con la
 * cadena exacta que entregó Google, y la copia sin recortar de la dirección.
 */
export function direccion(texto, { numeracion = true, lat = "-33.45", lng = "-70.66" } = {}) {
  return {
    direccion: texto,
    direccionExacta: texto,
    latitud: String(lat),
    longitud: String(lng),
    tieneNumeracion: numeracion,
  };
}

export function tramosValidos() {
  return {
    IDA: {
      origen: direccion("Avenida Siempre Viva 742, Santiago"),
      destino: direccion("Moneda 1025, Santiago", { lat: "-33.44", lng: "-70.65" }),
    },
    VUELTA: {
      origen: direccion("Moneda 1025, Santiago", { lat: "-33.44", lng: "-70.65" }),
      destino: direccion("Avenida Siempre Viva 742, Santiago"),
    },
  };
}

export function perfilConductor(extra = {}) {
  return {
    nombre: "Ana",
    apellido: "Pérez",
    email: "ana.perez@tellevoapp.cl",
    celular: "912345678",
    empresa_id: 1,
    rut: "12345678-9",
    banco_id: 2,
    tipo_cuenta: 1,
    numero_cuenta: "00012345",
    ...extra,
  };
}

export function perfilPasajero(extra = {}) {
  return {
    nombre: "Luis",
    apellido: "Soto",
    email: "luis.soto@tellevoapp.cl",
    celular: "987654321",
    empresa_id: 1,
    ...extra,
  };
}
