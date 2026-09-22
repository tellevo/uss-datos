/**
 * Las dos pestañas IDA / VUELTA con sus cuatro direcciones y su horario.
 *
 * EL ESTADO DE CADA SENTIDO VIVE SEPARADO, NO EN LOS INPUTS
 *
 * Un solo par de campos repintado al cambiar de pestaña es exactamente lo que
 * hizo que BUG-016 pasara inadvertido en autowebapp. Aquí cada sentido tiene su
 * propio objeto en el estado del formulario, y al cambiar de pestaña se aplica
 * `proponerVuelta`, que hereda CRUZADO: una vuelta es la ida invertida.
 */
import {
  SENTIDOS,
  DIAS_SEMANA,
  ETIQUETAS_DIAS,
  NOMBRES_DIAS,
  campoDireccion,
} from "../../compartido/constantes.js";
import CampoDireccion from "./CampoDireccion.jsx";

export default function BloqueTramos({
  tramos,
  sentidoActivo,
  alCambiarSentido,
  alCambiarDireccion,
  alCambiarHorario,
  claveGoogleMaps,
  errores,
}) {
  const tramo = tramos[sentidoActivo] ?? {};

  return (
    <fieldset className="bloque-tramos">
      <legend>Direcciones</legend>

      <div className="pestanas" role="tablist" aria-label="Sentido del viaje">
        {SENTIDOS.map((sentido) => (
          <button
            key={sentido}
            type="button"
            role="tab"
            aria-selected={sentido === sentidoActivo}
            className={sentido === sentidoActivo ? "pestana activa" : "pestana"}
            onClick={() => alCambiarSentido(sentido)}
          >
            {sentido}
          </button>
        ))}
      </div>

      <div role="tabpanel" aria-label={`Direcciones de ${sentidoActivo}`}>
        <CampoDireccion
          key={`${sentidoActivo}-origen`}
          etiqueta="Dirección de origen"
          identificador={`${sentidoActivo.toLowerCase()}-origen`}
          claveGoogleMaps={claveGoogleMaps}
          valor={tramo.origen}
          alCambiar={(direccion) => alCambiarDireccion(sentidoActivo, "origen", direccion)}
          error={errores[campoDireccion(sentidoActivo, "origen")]}
        />

        <CampoDireccion
          key={`${sentidoActivo}-destino`}
          etiqueta="Dirección de destino"
          identificador={`${sentidoActivo.toLowerCase()}-destino`}
          claveGoogleMaps={claveGoogleMaps}
          valor={tramo.destino}
          alCambiar={(direccion) => alCambiarDireccion(sentidoActivo, "destino", direccion)}
          error={errores[campoDireccion(sentidoActivo, "destino")]}
        />

        <BloqueHorario
          sentidoActivo={sentidoActivo}
          dias={tramo.dias ?? []}
          hora={tramo.hora ?? ""}
          alCambiarHorario={alCambiarHorario}
          errores={errores}
        />
      </div>

      <p className="nota">
        Solo se aceptan direcciones con número de calle, elegidas de la lista de
        sugerencias.
      </p>
    </fieldset>
  );
}

/**
 * Días de la semana como botones redondos y la hora de salida.
 *
 * El horario es opcional y va por sentido: mientras la vuelta no se toque,
 * copia el de la ida. La regla vive en `usarTramos`, no aquí: este componente
 * solo pinta lo que le llega.
 */
function BloqueHorario({ sentidoActivo, dias, hora, alCambiarHorario, errores }) {
  const prefijo = sentidoActivo.toLowerCase();

  function alternarDia(dia) {
    const nuevos = dias.includes(dia) ? dias.filter((d) => d !== dia) : [...dias, dia];
    alCambiarHorario?.(sentidoActivo, "dias", nuevos);
  }

  function fijarDias(nuevosDias) {
    alCambiarHorario?.(sentidoActivo, "dias", nuevosDias);
  }

  return (
    <div className="horario">
      <div className="campo campo-dias">
        <div className="dias-cabecera">
          <span className="etiqueta-campo" id={`${prefijo}-dias-etiqueta`}>
            Días
          </span>
          <div className="dias-accesos">
            <button
              type="button"
              className="boton-acceso"
              onClick={() => fijarDias(["lunes", "martes", "miercoles", "jueves", "viernes"])}
              title="Seleccionar lunes a viernes"
            >
              Lun–Vie
            </button>
            <button
              type="button"
              className="boton-acceso"
              onClick={() => fijarDias(DIAS_SEMANA)}
              title="Seleccionar todos los días"
            >
              Todos
            </button>
            {dias.length > 0 && (
              <button
                type="button"
                className="boton-acceso limpiar"
                onClick={() => fijarDias([])}
                title="Deseleccionar todos los días"
              >
                Limpiar
              </button>
            )}
          </div>
        </div>

        <div className="dias" role="group" aria-labelledby={`${prefijo}-dias-etiqueta`}>
          {DIAS_SEMANA.map((dia) => {
            const marcado = dias.includes(dia);
            const esFinSemana = dia === "sabado" || dia === "domingo";
            const clases = [
              "dia",
              marcado ? "marcado" : "",
              esFinSemana ? "fin-semana" : "",
            ]
              .filter(Boolean)
              .join(" ");

            return (
              <button
                key={dia}
                type="button"
                className={clases}
                aria-pressed={marcado}
                title={NOMBRES_DIAS[dia]}
                aria-label={NOMBRES_DIAS[dia]}
                onClick={() => alternarDia(dia)}
              >
                {ETIQUETAS_DIAS[dia]}
              </button>
            );
          })}
        </div>
        {errores[`${prefijo}_dias`] && (
          <p className="error" role="alert">
            {errores[`${prefijo}_dias`]}
          </p>
        )}
      </div>

      <div className="campo campo-hora">
        <label htmlFor={`${prefijo}-hora`}>Hora de salida</label>
        <input
          id={`${prefijo}-hora`}
          type="text"
          inputMode="numeric"
          placeholder="8:30"
          value={hora}
          onChange={(evento) => alCambiarHorario?.(sentidoActivo, "hora", evento.target.value)}
          aria-invalid={Boolean(errores.hora)}
        />
        {errores.hora && (
          <p className="error" id={`${prefijo}-hora-error`} role="alert">
            {errores.hora}
          </p>
        )}
      </div>
    </div>
  );
}
