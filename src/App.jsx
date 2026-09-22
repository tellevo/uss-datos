/**
 * Pantalla de inicio y navegación. Sin router: son tres pantallas y un router
 * traería una dependencia y un modo de fallo que este proyecto no necesita.
 */
import { useEffect, useState } from "react";

import { obtenerCatalogos, obtenerConfiguracion } from "./lib/api.js";
import FormularioPerfil from "./componentes/FormularioPerfil.jsx";
import ListadoPerfiles from "./componentes/ListadoPerfiles.jsx";

export default function App() {
  const [pantalla, setPantalla] = useState("inicio");
  const [catalogos, setCatalogos] = useState(null);
  const [configuracion, setConfiguracion] = useState(null);

  useEffect(() => {
    obtenerCatalogos().then(({ cuerpo }) => setCatalogos(cuerpo));
    obtenerConfiguracion().then(({ cuerpo }) => setConfiguracion(cuerpo));
  }, []);

  if (!catalogos || !configuracion) {
    return <main className="cargando">Cargando…</main>;
  }

  const volver = () => setPantalla("inicio");

  return (
    <main className="aplicacion">
      <h1>Captura de perfiles</h1>

      <p className="sutil">
        Instalación: <strong>{configuracion.instalacion}</strong> · Catálogos del{" "}
        <strong>{catalogos.snapshot.fecha}</strong>
      </p>

      {!configuracion.claveGoogleMaps && (
        <p className="error-general" role="alert">
          No hay clave de Google Maps configurada. Sin ella no se pueden capturar
          direcciones y no se podrá guardar ningún perfil.
        </p>
      )}

      {pantalla === "inicio" && (
        <nav className="menu">
          <button type="button" onClick={() => setPantalla("conductor")}>
            Capturar conductor
          </button>
          <button type="button" onClick={() => setPantalla("pasajero")}>
            Capturar pasajero
          </button>
          <button type="button" onClick={() => setPantalla("listado")}>
            Ver capturados
          </button>
        </nav>
      )}

      {(pantalla === "conductor" || pantalla === "pasajero") && (
        <FormularioPerfil
          key={pantalla}
          tipoPerfil={pantalla}
          catalogos={catalogos}
          claveGoogleMaps={configuracion.claveGoogleMaps}
          empresaPorDefecto={configuracion.empresaPorDefecto}
          alVolver={volver}
        />
      )}

      {pantalla === "listado" && <ListadoPerfiles alVolver={volver} />}
    </main>
  );
}
