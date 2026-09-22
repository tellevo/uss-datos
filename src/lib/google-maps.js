/**
 * Carga del SDK de Google Maps con la librería Places.
 *
 * Una sola promesa compartida por toda la aplicación: si dos campos de dirección
 * se montan a la vez, no se inyectan dos veces el mismo script.
 */
let promesaDeCarga = null;

export const ERROR_SIN_CLAVE = "SIN_CLAVE";
export const ERROR_CARGA = "ERROR_CARGA";

export function cargarGoogleMaps(clave) {
  if (promesaDeCarga) return promesaDeCarga;

  if (!clave) {
    promesaDeCarga = Promise.reject(new Error(ERROR_SIN_CLAVE));
    // Sin este `catch` de cortesía, el rechazo inmediato se reporta como
    // promesa no manejada antes de que ningún componente llegue a suscribirse.
    promesaDeCarga.catch(() => {});
    return promesaDeCarga;
  }

  if (globalThis.google?.maps?.places) {
    promesaDeCarga = Promise.resolve(globalThis.google.maps);
    return promesaDeCarga;
  }

  promesaDeCarga = new Promise((resolver, rechazar) => {
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(clave)}&libraries=places`;
    script.async = true;
    script.defer = true;
    script.onload = () => resolver(globalThis.google.maps);
    script.onerror = () => rechazar(new Error(ERROR_CARGA));
    document.head.appendChild(script);
  });

  return promesaDeCarga;
}

/** Para los tests: olvida la carga anterior. */
export function reiniciarCargaGoogleMaps() {
  promesaDeCarga = null;
}

/**
 * Extrae de un `place` de Places lo único que este proyecto guarda.
 *
 * `tieneNumeracion` sale de los `address_components`, igual que en el hook
 * `GoogleAutocomplete` de autowebapp: es el dato con el que después se bloquea
 * el guardado.
 *
 * LAS COORDENADAS VIAJAN COMO TEXTO
 *
 * `lat()` y `lng()` devuelven números de JavaScript. Se convierten a texto aquí
 * y se guardan así hasta la base: lo que queda registrado es exactamente la
 * cadena que produjo Google, sin que ninguna capa intermedia la reinterprete
 * como coma flotante. Al volcar se convierte a `double precision`, que es donde
 * la decisión de precisión la toma PostgreSQL y no este proyecto.
 */
export function direccionDesdeLugar(lugar) {
  if (!lugar?.geometry?.location) return null;

  const direccion = lugar.formatted_address ?? "";

  return {
    direccion,
    // El texto tal cual lo entrega Google, sin recortar. La columna real es
    // varchar(255); si alguna dirección la excede, esta copia conserva el
    // original completo para que el volcado sepa qué se perdió.
    direccionExacta: direccion,
    latitud: String(lugar.geometry.location.lat()),
    longitud: String(lugar.geometry.location.lng()),
    tieneNumeracion: (lugar.address_components ?? []).some((componente) =>
      componente.types.includes("street_number"),
    ),
  };
}
