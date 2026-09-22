export default function CampoSelector({
  etiqueta,
  identificador,
  valor,
  alCambiar,
  opciones,
  error,
  textoVacio = "Selecciona…",
}) {
  return (
    <div className="campo">
      <label htmlFor={identificador}>{etiqueta}</label>
      <select
        id={identificador}
        value={valor ?? ""}
        onChange={(evento) => alCambiar(evento.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${identificador}-error` : undefined}
      >
        <option value="">{textoVacio}</option>
        {opciones.map((opcion) => (
          <option key={opcion.id} value={opcion.id}>
            {opcion.etiqueta}
          </option>
        ))}
      </select>
      {error && (
        <p className="error" id={`${identificador}-error`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
