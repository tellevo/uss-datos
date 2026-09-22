/**
 * Formulario de captura. Uno solo para los dos tipos de perfil: comparten todo
 * salvo el bloque bancario, que solo existe para el conductor porque el perfil
 * de pasajero no usa RUT ni datos de cuenta. Para el conductor el bloque es
 * OPCIONAL: se llena si la persona lo da, y cada campo vale por sí solo.
 */
import { usarFormularioPerfil } from "../ganchos/usarFormularioPerfil.js";
import CampoTexto from "./CampoTexto.jsx";
import CampoSelector from "./CampoSelector.jsx";
import BloqueTramos from "./BloqueTramos.jsx";
import ModalGuardado from "./ModalGuardado.jsx";

export default function FormularioPerfil({
  tipoPerfil,
  catalogos,
  claveGoogleMaps,
  empresaPorDefecto,
  alVolver,
}) {
  // Solo se preselecciona si la empresa existe en el catálogo de esta
  // instalación: elegir un id que no está en la lista dejaría el selector en
  // blanco sin explicación.
  const empresaInicial = catalogos.empresas.some((e) => e.id === empresaPorDefecto)
    ? empresaPorDefecto
    : "";

  const formulario = usarFormularioPerfil(tipoPerfil, empresaInicial);
  const esConductor = tipoPerfil === "conductor";

  const empresas = catalogos.empresas.map((empresa) => ({
    id: empresa.id,
    etiqueta: empresa.nombre,
  }));

  function alEnviar(evento) {
    evento.preventDefault();
    formulario.enviar();
  }

  return (
    <form className="formulario" onSubmit={alEnviar} noValidate>
      <header className="encabezado-formulario">
        <button type="button" className="enlace" onClick={alVolver}>
          ← Volver
        </button>
        <h2>{esConductor ? "Perfil de conductor" : "Perfil de pasajero"}</h2>
      </header>

      {formulario.resultado && (
        <ModalGuardado
          tipoPerfil={tipoPerfil}
          advertencias={formulario.resultado.advertencias}
          alCerrar={formulario.limpiarResultado}
        />
      )}

      {formulario.erroresGenerales.length > 0 && (
        <div className="error-general" role="alert">
          {formulario.erroresGenerales.map((mensaje) => (
            <p key={mensaje}>{mensaje}</p>
          ))}
        </div>
      )}

      <fieldset>
        <legend>Datos de la persona</legend>

        <CampoTexto
          etiqueta="Email"
          identificador="email"
          tipo="email"
          valor={formulario.perfil.email}
          alCambiar={(valor) => formulario.cambiarCampo("email", valor)}
          error={formulario.errores.email}
        />

        <CampoSelector
          etiqueta="Empresa"
          identificador="empresa_id"
          valor={formulario.perfil.empresa_id}
          alCambiar={(valor) => formulario.cambiarCampo("empresa_id", valor)}
          opciones={empresas}
          error={formulario.errores.empresa_id}
          textoVacio="Selecciona una empresa…"
        />

        <CampoTexto
          etiqueta="Nombre"
          identificador="nombre"
          valor={formulario.perfil.nombre}
          alCambiar={(valor) => formulario.cambiarCampo("nombre", valor)}
          error={formulario.errores.nombre}
        />

        <CampoTexto
          etiqueta="Apellido"
          identificador="apellido"
          valor={formulario.perfil.apellido}
          alCambiar={(valor) => formulario.cambiarCampo("apellido", valor)}
          error={formulario.errores.apellido}
        />

        <CampoTexto
          etiqueta="Celular"
          identificador="celular"
          valor={formulario.perfil.celular}
          alCambiar={(valor) => formulario.cambiarCampo("celular", valor)}
          error={formulario.errores.celular}
          inputMode="numeric"
          maxLength={9}
          ayuda="9 dígitos, sin el +56."
        />
      </fieldset>

      {esConductor && (
        <BloqueBancario formulario={formulario} catalogos={catalogos} />
      )}

      <BloqueTramos
        tramos={formulario.tramos.tramos}
        sentidoActivo={formulario.tramos.sentidoActivo}
        alCambiarSentido={formulario.tramos.cambiarSentido}
        alCambiarDireccion={formulario.tramos.cambiarDireccion}
        alCambiarHorario={formulario.tramos.cambiarHorario}
        claveGoogleMaps={claveGoogleMaps}
        errores={formulario.errores}
      />

      <button type="submit" className="principal" disabled={formulario.enviando}>
        {formulario.enviando ? "Guardando…" : "Guardar perfil"}
      </button>
    </form>
  );
}

function BloqueBancario({ formulario, catalogos }) {
  const bancos = catalogos.bancos.map((banco) => ({
    id: banco.id,
    etiqueta: banco.nombre_largo || banco.nombre_corto,
  }));

  const tiposCuenta = catalogos.tiposCuenta.map((tipo) => ({
    id: tipo.id,
    etiqueta: tipo.descripcion || tipo.nombre,
  }));

  return (
    <fieldset>
      <legend>Datos bancarios (opcional)</legend>

      <CampoTexto
        etiqueta="RUT"
        identificador="rut"
        valor={formulario.perfil.rut}
        alCambiar={(valor) => formulario.cambiarCampo("rut", valor)}
        error={formulario.errores.rut}
        ayuda="Sin puntos y con guión. Por ejemplo: 12345678-9"
      />

      <CampoSelector
        etiqueta="Banco"
        identificador="banco_id"
        valor={formulario.perfil.banco_id}
        alCambiar={(valor) => formulario.cambiarCampo("banco_id", valor)}
        opciones={bancos}
        error={formulario.errores.banco_id}
        textoVacio="Selecciona un banco…"
      />

      <CampoSelector
        etiqueta="Tipo de cuenta"
        identificador="tipo_cuenta"
        valor={formulario.perfil.tipo_cuenta}
        alCambiar={(valor) => formulario.cambiarCampo("tipo_cuenta", valor)}
        opciones={tiposCuenta}
        error={formulario.errores.tipo_cuenta}
        textoVacio="Selecciona un tipo…"
      />

      <CampoTexto
        etiqueta="Número de cuenta"
        identificador="numero_cuenta"
        valor={formulario.perfil.numero_cuenta}
        alCambiar={(valor) => formulario.cambiarCampo("numero_cuenta", valor)}
        error={formulario.errores.numero_cuenta}
        inputMode="numeric"
      />
    </fieldset>
  );
}
