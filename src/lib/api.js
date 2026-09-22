/** Llamadas a la API local. */

async function pedir(ruta, opciones) {
  const respuesta = await fetch(ruta, opciones);
  const cuerpo = await respuesta.json().catch(() => ({}));
  return { estado: respuesta.status, ok: respuesta.ok, cuerpo };
}

export const obtenerConfiguracion = () => pedir("/api/configuracion");
export const obtenerCatalogos = () => pedir("/api/catalogos");
export const obtenerPerfiles = () => pedir("/api/perfiles");
export const obtenerPerfil = (uuid) => pedir(`/api/perfiles/${uuid}`);

export const crearPerfil = (cuerpo) =>
  pedir("/api/perfiles", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(cuerpo),
  });
