/**
 * Lo capturado en esta instalación, para confirmarlo sin abrir el archivo
 * SQLite a mano.
 */
import { useEffect, useState } from "react";

import { obtenerPerfiles, obtenerPerfil } from "../lib/api.js";

export default function ListadoPerfiles({ alVolver }) {
  const [perfiles, setPerfiles] = useState([]);
  const [detalle, setDetalle] = useState(null);

  useEffect(() => {
    obtenerPerfiles().then(({ cuerpo }) => setPerfiles(cuerpo.perfiles ?? []));
  }, []);

  function abrir(uuid) {
    obtenerPerfil(uuid).then(({ cuerpo }) => setDetalle(cuerpo));
  }

  return (
    <section className="listado">
      <header className="encabezado-formulario">
        <button type="button" className="enlace" onClick={alVolver}>
          ← Volver
        </button>
        <h2>Perfiles capturados</h2>
      </header>

      {perfiles.length === 0 && <p>Todavía no hay perfiles capturados.</p>}

      <ul>
        {perfiles.map((perfil) => (
          <li key={perfil.captura_uuid}>
            <button type="button" className="fila" onClick={() => abrir(perfil.captura_uuid)}>
              <span className={`etiqueta ${perfil.captura_tipo_perfil}`}>
                {perfil.captura_tipo_perfil}
              </span>
              <span className="nombre">
                {perfil.name} {perfil.lastname}
              </span>
              <span className="email">{perfil.email}</span>
              <span className="fecha">{perfil.captura_fecha.slice(0, 16).replace("T", " ")}</span>
            </button>
          </li>
        ))}
      </ul>

      {detalle && <DetallePerfil detalle={detalle} alCerrar={() => setDetalle(null)} />}
    </section>
  );
}

function DetallePerfil({ detalle, alCerrar }) {
  return (
    <div className="detalle">
      <h3>
        {detalle.perfil.name} {detalle.perfil.lastname}
      </h3>
      <p className="sutil">
        {detalle.perfil.captura_tipo_perfil} · {detalle.perfil.email} ·{" "}
        +{detalle.perfil.celular}
      </p>

      {detalle.tramos.map((tramo) => (
        <div key={tramo.sentido} className="tramo">
          <h4>{tramo.sentido}</h4>
          <p>
            <strong>Origen:</strong> {tramo.origen}
          </p>
          <p>
            <strong>Destino:</strong> {tramo.destino}
          </p>
        </div>
      ))}

      <button type="button" className="enlace" onClick={alCerrar}>
        Cerrar
      </button>
    </div>
  );
}
