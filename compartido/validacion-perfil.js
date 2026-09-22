/**
 * Validación de los datos de perfil.
 *
 * PARIDAD CON AUTOWEBAPP
 *
 * Las reglas y los mensajes son los de `validate_perfil/1` en
 * `autowebapp/lib/autowebapp_web/conductor/editar_perfil_live.ex`. Se repiten
 * aquí, no se importan: los dos proyectos son independientes.
 *
 * Contraste hecho el 2026-09-13 contra `editar_perfil_live.ex`: los 11 mensajes
 * que existen en ambos lados son IDENTICOS carácter a carácter. Si alguno se
 * cambia allá, hay que cambiarlo aquí: no hay nada automático que lo detecte,
 * porque los dos proyectos son independientes a propósito.
 *
 * Diferencias deliberadas, todas por campos que allá no existen:
 *
 * 1. `email` se valida. En autowebapp el email viene de la sesión y el campo es
 *    de solo lectura; aquí no hay sesión previa, así que el operador lo escribe
 *    y hay que validarlo. Mensajes propios.
 * 2. `empresa_id` se valida. Misma razón: en autowebapp viene de la sesión.
 *
 * 3. (2026-09-14) Los datos bancarios del conductor son OPCIONALES. En
 *    autowebapp el bloque bancario es obligatorio; aquí el operador puede
 *    guardar un conductor sin RUT ni cuenta. Cuando un campo viene lleno se
 *    exige su forma, igual que allá; si viene vacío se guarda NULL en las
 *    columnas reales, que ya lo permiten (`docs/columnas-destino.md`).
 *
 * El módulo devuelve la LISTA COMPLETA de problemas, no el primero. Es el
 * contrato que autowebapp acordó con core-empresas el 2026-07-27, y la razón
 * por la que la pantalla puede pintar dos campos en rojo a la vez.
 */
import { BANCO_ESTADO_ID, TIPO_CUENTA_RUT_ID } from "./constantes.js";

const RUT_VALIDO = /^\d{1,8}-[0-9kK]{1}$/;
const SOLO_DIGITOS = /^\d+$/;
// Suficiente para atajar un tipeo; la verdad sobre un email la tiene el envío.
const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const texto = (valor) => String(valor ?? "").trim();

/**
 * @param {object} datos campos del formulario
 * @param {'conductor'|'pasajero'} tipoPerfil
 * @returns {Array<{campo: string, mensaje: string}>}
 */
export function validarPerfil(datos, tipoPerfil) {
  const errores = [];
  const agregar = (campo, mensaje) => errores.push({ campo, mensaje });

  const nombre = texto(datos.nombre);
  if (nombre === "") agregar("nombre", "El nombre es obligatorio.");
  else if (nombre.length < 2)
    agregar("nombre", "El nombre debe tener al menos 2 caracteres.");

  const apellido = texto(datos.apellido);
  if (apellido === "") agregar("apellido", "El apellido es obligatorio.");
  else if (apellido.length < 2)
    agregar("apellido", "El apellido debe tener al menos 2 caracteres.");

  // Celular chileno: 9 dígitos que empiezan con 9, sin el prefijo país.
  const celular = texto(datos.celular);
  if (celular === "") agregar("celular", "El número de celular es obligatorio.");
  else if (!SOLO_DIGITOS.test(celular))
    agregar("celular", "El celular debe contener solo números.");
  else if (celular.length !== 9)
    agregar("celular", "El celular debe tener exactamente 9 dígitos.");
  else if (!celular.startsWith("9"))
    agregar("celular", "El celular debe comenzar con 9.");

  const email = texto(datos.email);
  if (email === "") agregar("email", "El email es obligatorio.");
  else if (!EMAIL_VALIDO.test(email))
    agregar("email", "Ingrese un email válido.");

  if (texto(datos.empresa_id) === "") agregar("empresa_id", "Seleccione una empresa.");

  if (tipoPerfil === "conductor") {
    errores.push(...validarDatosBancarios(datos));
  }

  return errores;
}

function validarDatosBancarios(datos) {
  const errores = [];
  const agregar = (campo, mensaje) => errores.push({ campo, mensaje });

  // Cada campo bancario se valida por su cuenta: un campo vacío no bloquea y
  // un campo lleno no escapa a su forma.

  // RUT sin puntos y con guion, como lo exige autowebapp. Si no viene, el
  // perfil se guarda sin él.
  const rut = texto(datos.rut);
  if (rut !== "" && !RUT_VALIDO.test(rut))
    agregar("rut", "Ingrese un rut válido sin puntos y con guión.");

  // banco_id y tipo_cuenta no llevan forma propia: solo deben apuntar a un
  // elemento del catálogo, y eso lo comprueba el servidor cuando vienen llenos.

  const numeroCuenta = texto(datos.numero_cuenta);
  if (numeroCuenta !== "" && !SOLO_DIGITOS.test(numeroCuenta))
    agregar("numero_cuenta", "Ingrese solo números en el campo.");

  return errores;
}

/**
 * Número de cuenta derivado del RUT cuando la combinación elegida lo exige.
 *
 * Banco Estado + Cuenta Rut significa que el número de cuenta ES el RUT sin
 * puntos, sin guion y sin dígito verificador. Se aplica dos veces, igual que en
 * autowebapp: en el formulario para que el operador lo vea, y otra vez antes de
 * persistir, que es la que manda. Sin la segunda, un número tecleado a mano
 * quedaría guardado contradiciendo la combinación elegida.
 *
 * @returns {string} el número que corresponde guardar
 */
export function resolverNumeroCuenta({ banco_id, tipo_cuenta, rut, numero_cuenta }) {
  const esCuentaRut =
    Number(banco_id) === BANCO_ESTADO_ID && Number(tipo_cuenta) === TIPO_CUENTA_RUT_ID;

  if (!esCuentaRut) return texto(numero_cuenta);

  const rutLimpio = texto(rut).replace(/\./g, "");
  const sinDigitoVerificador = rutLimpio.includes("-")
    ? rutLimpio.split("-")[0]
    : rutLimpio;

  return sinDigitoVerificador;
}
