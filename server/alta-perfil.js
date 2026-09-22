/**
 * Caso de uso del alta: validar, normalizar y persistir.
 *
 * Vive fuera de la capa HTTP para poder ejercitarlo sin servidor, y fuera de la
 * capa de base de datos para que esa se limite a escribir.
 */
import { validarPerfil, resolverNumeroCuenta } from "../compartido/validacion-perfil.js";
import { validarTramos } from "../compartido/validacion-direcciones.js";
import { TIPOS_PERFIL } from "../compartido/constantes.js";
import { existeEnCatalogo } from "./bd/catalogos.js";
import {
  guardarPerfil,
  emailYaCapturado,
  celularYaCapturado,
  buscarAdvertencias,
} from "./bd/perfiles.js";

/**
 * @returns {{ok: true, uuid: string, advertencias: string[]}
 *          | {ok: false, errores: Array<{campo: string, mensaje: string}>}}
 */
export function altaDePerfil(bd, { tipoPerfil, perfil = {}, tramos = {} }, instalacion) {
  if (!TIPOS_PERFIL.includes(tipoPerfil)) {
    return {
      ok: false,
      errores: [{ campo: "tipo_perfil", mensaje: "Tipo de perfil desconocido." }],
    };
  }

  const errores = [
    ...validarPerfil(perfil, tipoPerfil),
    ...validarTramos(tramos),
    ...validarCatalogos(bd, perfil, tipoPerfil),
  ];

  if (errores.length > 0) return { ok: false, errores };

  // Email y celular identifican a la persona: si ya están, es la misma cargada
  // dos veces. Se comprueban juntos para que el operador vea de una sola vez
  // todo lo que tiene que corregir.
  const duplicados = [];

  if (emailYaCapturado(bd, perfil.email)) {
    duplicados.push({
      campo: "email",
      mensaje: "Ese email ya fue registrado en esta instalación.",
    });
  }

  if (celularYaCapturado(bd, perfil.celular)) {
    duplicados.push({
      campo: "celular",
      mensaje: "Ese celular ya fue registrado en esta instalación.",
    });
  }

  if (duplicados.length > 0) return { ok: false, errores: duplicados };

  const advertencias = buscarAdvertencias(bd, {
    rut: tipoPerfil === "conductor" ? perfil.rut : null,
  });

  // La regla de Cuenta RUT se aplica aquí otra vez, no solo en el formulario:
  // lo que se guarda no puede depender de lo que quedó escrito en pantalla.
  // Con el bloque bancario opcional, la regla solo dispara si el RUT y la
  // combinación Banco Estado + Cuenta Rut vinieron llenos: sin RUT no hay
  // número que derivar.
  const perfilNormalizado = {
    ...perfil,
    nombre: String(perfil.nombre).trim(),
    apellido: String(perfil.apellido).trim(),
    email: String(perfil.email).trim(),
    celular: String(perfil.celular).trim(),
    rut: tipoPerfil === "conductor" ? textoLimpio(perfil.rut) : null,
    numero_cuenta:
      tipoPerfil === "conductor" ? resolverNumeroCuenta(perfil) : null,
  };

  const { captura_uuid } = guardarPerfil(bd, {
    tipoPerfil,
    perfil: perfilNormalizado,
    tramos,
    instalacion,
  });

  return { ok: true, uuid: captura_uuid, advertencias };
}

const textoLimpio = (valor) => String(valor ?? "").trim();

/**
 * Los identificadores tienen que existir en el catálogo local: si no, el perfil
 * guardaría un id que al volcar no apunta a nada.
 */
function validarCatalogos(bd, perfil, tipoPerfil) {
  const errores = [];

  if (
    String(perfil.empresa_id ?? "").trim() !== "" &&
    !existeEnCatalogo(bd, "empresa", perfil.empresa_id)
  ) {
    errores.push({ campo: "empresa_id", mensaje: "Esa empresa no es válida." });
  }

  if (tipoPerfil !== "conductor") return errores;

  if (
    String(perfil.banco_id ?? "").trim() !== "" &&
    !existeEnCatalogo(bd, "bancos", perfil.banco_id)
  ) {
    errores.push({ campo: "banco_id", mensaje: "Ese banco no es válido." });
  }

  if (
    String(perfil.tipo_cuenta ?? "").trim() !== "" &&
    !existeEnCatalogo(bd, "tipo_cuenta", perfil.tipo_cuenta)
  ) {
    errores.push({ campo: "tipo_cuenta", mensaje: "Ese tipo de cuenta no es válido." });
  }

  return errores;
}
