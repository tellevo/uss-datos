export default function CampoTexto({
  etiqueta,
  identificador,
  valor,
  alCambiar,
  error,
  tipo = "text",
  ayuda,
  ...resto
}) {
  return (
    <div className="campo">
      <label htmlFor={identificador}>{etiqueta}</label>
      <input
        id={identificador}
        type={tipo}
        value={valor ?? ""}
        onChange={(evento) => alCambiar(evento.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${identificador}-error` : undefined}
        {...resto}
      />
      {ayuda && <p className="ayuda">{ayuda}</p>}
      {error && (
        <p className="error" id={`${identificador}-error`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
