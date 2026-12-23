import React, { useEffect, useState, useCallback } from 'react';
import api from './api';
import { Scale, Plus, Trash2, Save, Send, Download, ShoppingCart, ArrowLeft, X, Paperclip, AlertTriangle, RotateCcw } from 'lucide-react';
import CuadroComparativo, { HistorialDecisiones, exportarCuadroPDF, refCC, pesos, colorEstado, NOMBRE_INSTANCIA } from './CuadroComparativo';

const EDITABLES = ['BORRADOR', 'OBSERVADO'];
const IVAS = ['21%', '10.5%', '27%', '0%'];
const MAX_ADJUNTO_MB = 6;

const errorDe = (err) => {
  const m = err.response?.data?.message;
  return Array.isArray(m) ? m.join(' ') : m || err.message;
};

const presupuestoVacio = () => ({
  id: null, proveedor: '', fecha: new Date().toISOString().slice(0, 10), validez: '', moneda: 'PESOS',
  condicion_pago: '', plazo_entrega: '', observaciones: '', adjunto: undefined, adjunto_nombre: '', precios: {},
});

const Comparativos = ({ user }) => {
  // Borrado lógico: solo la cuenta de IT; los eliminados solo le aparecen a ella
  const puedeEliminar = !!user?.puede_eliminar_registros;
  const [lista, setLista] = useState([]);
  const [vista, setVista] = useState('lista'); // lista | nuevo | detalle
  const [actual, setActual] = useState(null);
  const [cargando, setCargando] = useState(false);

  const cargarLista = useCallback(async () => {
    try {
      const res = await api.get('/api/comparativos');
      setLista(res.data || []);
    } catch (err) {
      alert('No se pudieron cargar los comparativos: ' + errorDe(err));
    }
  }, []);

  useEffect(() => { cargarLista(); }, [cargarLista]);

  const abrir = async (id) => {
    setCargando(true);
    try {
      const res = await api.get(`/api/comparativos/${id}`);
      setActual(res.data);
      setVista('detalle');
    } catch (err) {
      alert('No se pudo abrir el comparativo: ' + errorDe(err));
    } finally {
      setCargando(false);
    }
  };

  const volver = () => { setVista('lista'); setActual(null); cargarLista(); };

  const eliminarLogico = async (c, restaurar = false) => {
    const texto = restaurar
      ? `¿Restaurar ${refCC(c.id)}?`
      : `¿Eliminar ${refCC(c.id)}? Deja de verse para los demás y sus solicitudes quedan libres. Lo podés restaurar desde acá.`;
    if (!window.confirm(texto)) return;
    try {
      await api.patch(`/api/comparativos/${c.id}/${restaurar ? 'restaurar' : 'eliminar'}`);
      cargarLista();
    } catch (err) {
      alert('Error: ' + errorDe(err));
    }
  };

  return (
    <div style={styles.container}>
      {vista === 'lista' && (
        <div style={styles.card}>
          <div style={styles.cabecera}>
            <h2 style={styles.header}><Scale size={26} /> Cuadros comparativos</h2>
            <button style={styles.btnPrimario} onClick={() => setVista('nuevo')}><Plus size={16} /> Nuevo comparativo</button>
          </div>
          <p style={styles.ayuda}>
            Hasta $200.000 es compra directa. De $200.001 a $1.000.000 hacen falta 2 presupuestos y aprueba un Coordinador de compras.
            Más de $1.000.000: 3 presupuestos y aprueba el Directorio. Las compras programadas las aprueba el Directorio.
            Cargás los presupuestos, sugerís uno y quien aprueba elige cuál se compra. Manda el presupuesto más caro del cuadro (total con IVA).
          </p>
          <div style={{ overflowX: 'auto' }}>
            <table style={styles.tabla}>
              <thead>
                <tr>
                  <th style={styles.th}>Nº</th>
                  <th style={styles.th}>Fecha</th>
                  <th style={styles.th}>Solicitudes</th>
                  <th style={styles.th}>Estado</th>
                  <th style={styles.th}>Total aprobado</th>
                  <th style={styles.th}>Aprueba</th>
                  <th style={styles.th}>Armó</th>
                  {puedeEliminar && <th style={styles.th}>Eliminar</th>}
                </tr>
              </thead>
              <tbody>
                {lista.length === 0 && <tr><td colSpan={puedeEliminar ? 8 : 7} style={styles.vacio}>Todavía no hay comparativos.</td></tr>}
                {lista.map((c) => (
                  <tr key={c.id} style={{ cursor: 'pointer', ...(c.eliminado ? { background: '#f8fafc', color: '#94a3b8' } : {}) }} onClick={() => abrir(c.id)}>
                    <td style={{ ...styles.td, fontWeight: '800' }}>
                      <span style={c.eliminado ? { textDecoration: 'line-through' } : {}}>{refCC(c.id)}</span>
                      {c.eliminado && <div style={styles.badgeEliminado} title={`Eliminado por ${c.eliminado_por_email || ''} el ${c.eliminado_fecha ? new Date(c.eliminado_fecha).toLocaleString('es-AR') : ''}`}>ELIMINADO</div>}
                    </td>
                    <td style={styles.td}>{new Date(c.fecha_creacion).toLocaleDateString('es-AR')}</td>
                    <td style={styles.td}>{c.solicitudes.map((s) => `SC-${s.id}`).join(', ')}</td>
                    <td style={styles.td}><span style={colorEstado(c.estado)}>{c.estado}</span></td>
                    <td style={styles.td}>{c.total_adjudicado ? pesos(c.total_adjudicado) : '-'}</td>
                    <td style={styles.td}>{c.instancia ? NOMBRE_INSTANCIA[c.instancia].split(' (')[0] : '-'}</td>
                    <td style={styles.td}>{c.creado_por_nombre}</td>
                    {puedeEliminar && (
                      <td style={styles.td} onClick={(e) => e.stopPropagation()}>
                        {c.eliminado ? (
                          <button style={styles.btnRestaurar} onClick={() => eliminarLogico(c, true)} title="Restaurar comparativo"><RotateCcw size={15} /></button>
                        ) : (
                          <button style={styles.btnEliminar} onClick={() => eliminarLogico(c)} title="Eliminar comparativo (se puede restaurar)"><Trash2 size={15} /></button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {cargando && <div style={styles.vacio}>Abriendo...</div>}
        </div>
      )}

      {vista === 'nuevo' && <NuevoComparativo onCancelar={volver} onCreado={(id) => abrir(id)} />}

      {vista === 'detalle' && actual && (
        <DetalleComparativo comparativo={actual} onVolver={volver} onRecargar={() => abrir(actual.id)} />
      )}
    </div>
  );
};

// --- Alta: se eligen una o más solicitudes y se toman sus ítems pendientes ---
const NuevoComparativo = ({ onCancelar, onCreado }) => {
  const [solicitudes, setSolicitudes] = useState([]);
  const [marcadas, setMarcadas] = useState([]);
  const [items, setItems] = useState([]);
  const [programada, setProgramada] = useState(false);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    api.get('/api/ordenes-compra/solicitudes-pendientes')
      .then((res) => setSolicitudes(res.data || []))
      .catch((err) => alert('No se pudieron cargar las solicitudes: ' + errorDe(err)));
  }, []);

  const toggle = (s) => {
    if (marcadas.includes(s.id)) {
      setMarcadas(marcadas.filter((id) => id !== s.id));
      setItems(items.filter((i) => i.solicitud_id !== s.id));
    } else {
      setMarcadas([...marcadas, s.id]);
      const pendientes = (s.avance || []).filter((a) => a.pendiente > 0).map((a) => ({
        clave: `${s.id}-${a.idx}`, solicitud_id: s.id, solicitud_item_idx: a.idx, producto: a.producto, cantidad: a.pendiente,
      }));
      setItems([...items, ...pendientes]);
      if (s.es_programada) setProgramada(true);
    }
  };

  const cambiarItem = (clave, campo, valor) => setItems(items.map((i) => (i.clave === clave ? { ...i, [campo]: valor } : i)));

  const crear = async () => {
    if (!marcadas.length) return alert('Elegí al menos una solicitud.');
    if (!items.length) return alert('El comparativo necesita al menos un ítem.');
    setGuardando(true);
    try {
      const res = await api.post('/api/comparativos', {
        solicitudIds: marcadas,
        es_programada: programada,
        items: items.map((i) => ({
          producto: i.producto,
          cantidad: Number(i.cantidad),
          ...(i.solicitud_id ? { solicitud_id: i.solicitud_id, solicitud_item_idx: i.solicitud_item_idx } : {}),
        })),
      });
      onCreado(res.data.id);
    } catch (err) {
      alert('Error: ' + errorDe(err));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div style={styles.card}>
      <div style={styles.cabecera}>
        <h2 style={styles.header}><Plus size={24} /> Nuevo cuadro comparativo</h2>
        <button style={styles.btnSecundario} onClick={onCancelar}><ArrowLeft size={16} /> Volver</button>
      </div>

      <label style={styles.label}>1. Solicitudes a cotizar</label>
      <p style={styles.ayuda}>Podés juntar varias solicitudes en un mismo comparativo. Se cargan los ítems que les faltan comprar.</p>
      <div style={styles.listaSolicitudes}>
        {solicitudes.length === 0 && <div style={styles.vacio}>No hay solicitudes aprobadas pendientes.</div>}
        {solicitudes.map((s) => {
          const ocupada = !!s.comparativo_en_curso;
          return (
            <label key={s.id} style={{ ...styles.filaSolicitud, ...(marcadas.includes(s.id) ? styles.filaMarcada : {}), ...(ocupada ? { opacity: 0.55, cursor: 'not-allowed' } : {}) }}>
              <input type="checkbox" disabled={ocupada} checked={marcadas.includes(s.id)} onChange={() => toggle(s)} />
              <strong>SC-{s.id}</strong>
              <span>{s.solicitante}</span>
              <span style={{ color: '#64748b' }}>{s.area}</span>
              <span style={styles.badgeMonto}>{s.monto_estimado || 'Hasta 200.000'}</span>
              {s.es_programada && <span style={styles.badgeMonto}>Programada</span>}
              {s.estado === 'COMPRA PARCIAL' && <span style={styles.badgeParcial}>COMPRA PARCIAL</span>}
              {ocupada && <span style={styles.badgeParcial}>En {refCC(s.comparativo_en_curso)}</span>}
            </label>
          );
        })}
      </div>

      <label style={{ ...styles.label, marginTop: '18px' }}>2. Ítems a cotizar</label>
      {items.map((i) => (
        <div key={i.clave} style={styles.filaItem}>
          <input style={{ ...styles.input, flex: 4 }} value={i.producto} onChange={(e) => cambiarItem(i.clave, 'producto', e.target.value)} />
          <input style={{ ...styles.input, flex: 1 }} type="number" min="0" step="any" value={i.cantidad} onChange={(e) => cambiarItem(i.clave, 'cantidad', e.target.value)} />
          <span style={styles.badgeSc}>{i.solicitud_id ? `SC-${i.solicitud_id}` : 'Manual'}</span>
          <button type="button" style={styles.btnIcono} onClick={() => setItems(items.filter((x) => x.clave !== i.clave))}><Trash2 size={16} /></button>
        </div>
      ))}
      <button type="button" style={styles.btnAgregar} onClick={() => setItems([...items, { clave: `m-${Date.now()}`, producto: '', cantidad: 1 }])}>
        <Plus size={14} /> Agregar ítem (ej: flete)
      </button>

      <label style={styles.check}>
        <input type="checkbox" checked={programada} onChange={(e) => setProgramada(e.target.checked)} />
        Compra programada (la aprueba el Directorio)
      </label>

      <button style={{ ...styles.btnPrimario, width: '100%', justifyContent: 'center', marginTop: '16px' }} onClick={crear} disabled={guardando}>
        <Save size={16} /> {guardando ? 'Creando...' : 'Crear comparativo'}
      </button>
    </div>
  );
};

// --- Detalle: presupuestos, sugerencia, envío y emisión de órdenes ---
const DetalleComparativo = ({ comparativo: c, onVolver, onRecargar }) => {
  const editable = EDITABLES.includes(c.estado);
  const [presupuesto, setPresupuesto] = useState(null); // formulario abierto
  const [cotizacion, setCotizacion] = useState(c.cotizacion_usd || '');
  const [motivo, setMotivo] = useState(c.motivo_adjudicacion || '');
  const [urgente, setUrgente] = useState(!!c.es_urgente);
  const [motivoUrgencia, setMotivoUrgencia] = useState(c.motivo_urgencia || '');
  const [proveedores, setProveedores] = useState([]);
  const [ocForm, setOcForm] = useState({ autoriza: 'LUCRECIA CAPÓ LLORENTE', direccionDescarga: 'Av Brigadier Gral San Martin 235 - 5900 Villa María - Cba.', formaPago: 'TRANSFERENCIA', retira: '', especificaciones: '' });
  const [trabajando, setTrabajando] = useState(false);
  // Prioritaria: proveedor elegido por ítem y qué ítems se emiten ahora
  const [asignacion, setAsignacion] = useState({});
  const [incluir, setIncluir] = useState({});
  const porItem = !!c.calculo.por_item;
  const emitidos = c.items_emitidos || [];
  const pendientes = c.items.filter((i) => !emitidos.includes(i.id));
  const ofertasDe = (itemId) => c.calculo.items.find((ci) => ci.id === itemId)?.ofertas || {};

  useEffect(() => {
    const a = {};
    const inc = {};
    c.items.forEach((i) => {
      const ofertas = c.calculo.items.find((ci) => ci.id === i.id)?.ofertas || {};
      const mejor = c.calculo.items.find((ci) => ci.id === i.id)?.mejor_presupuesto_id;
      const primera = Object.keys(ofertas)[0];
      a[i.id] = mejor ?? (primera ? Number(primera) : null);
      inc[i.id] = true;
    });
    setAsignacion(a);
    setIncluir(inc);
  }, [c]);

  useEffect(() => {
    setCotizacion(c.cotizacion_usd || '');
    setMotivo(c.motivo_adjudicacion || '');
    setUrgente(!!c.es_urgente);
    setMotivoUrgencia(c.motivo_urgencia || '');
  }, [c]);

  // Datos del panel de envío que se guardan juntos
  const datosEnvio = () => ({
    cotizacion_usd: cotizacion === '' ? null : Number(cotizacion),
    motivo_adjudicacion: motivo,
    es_urgente: urgente,
    motivo_urgencia: motivoUrgencia,
  });

  useEffect(() => {
    api.get('/api/proveedores').then((res) => setProveedores(res.data || [])).catch(() => {});
  }, []);

  const ejecutar = async (accion, mensajeOk) => {
    setTrabajando(true);
    try {
      const res = await accion();
      if (mensajeOk) alert(typeof mensajeOk === 'function' ? mensajeOk(res) : mensajeOk);
      onRecargar();
    } catch (err) {
      alert('Error: ' + errorDe(err));
    } finally {
      setTrabajando(false);
    }
  };

  // El comprador sugiere un presupuesto; quien aprueba elige el definitivo
  const sugerir = (presupuestoId) => ejecutar(() => api.patch(`/api/comparativos/${c.id}`, { presupuesto_sugerido_id: presupuestoId }));

  const eliminarPresupuesto = (p) => {
    if (!window.confirm(`¿Borrar el presupuesto de ${p.proveedor}?`)) return;
    ejecutar(() => api.delete(`/api/comparativos/${c.id}/presupuestos/${p.id}`));
  };

  const editarPresupuesto = (p) => {
    const precios = {};
    p.precios.forEach((pr) => { precios[pr.comparativo_item_id] = { precio_unitario: pr.precio_unitario, iva: pr.iva }; });
    setPresupuesto({ ...p, fecha: p.fecha || '', validez: p.validez || '', condicion_pago: p.condicion_pago || '', plazo_entrega: p.plazo_entrega || '', observaciones: p.observaciones || '', adjunto: undefined, precios });
  };

  const guardarDatos = () => ejecutar(() => api.patch(`/api/comparativos/${c.id}`, datosEnvio()), 'Datos guardados.');

  const enviar = () => {
    const texto = porItem
      ? (c.calculo.tramo.instancia === 'NINGUNA'
        ? 'Compra prioritaria que no supera $200.000: queda aprobada sin pasar por aprobadores y podés emitir las órdenes eligiendo el proveedor de cada ítem. ¿Continuar?'
        : `Compra prioritaria: se envía a aprobación de ${NOMBRE_INSTANCIA[c.calculo.tramo.instancia]}, que aprueba el cuadro completo una sola vez hasta ${pesos(c.calculo.monto_maximo)} (suma del precio más alto de cada ítem). Después emitís las órdenes eligiendo el proveedor de cada ítem. ¿Continuar?`)
      : c.calculo.tramo.instancia === 'NINGUNA'
        ? 'Ningún presupuesto supera $200.000: queda aprobado el presupuesto sugerido sin pasar por aprobadores. ¿Continuar?'
        : `Se envía a aprobación de: ${NOMBRE_INSTANCIA[c.calculo.tramo.instancia]}, que elegirá qué presupuesto aprobar. Se les avisa por mail. ¿Continuar?`;
    if (urgente && !motivoUrgencia.trim()) return alert('Indicá el motivo de la urgencia.');
    const avisoUrgente = urgente && c.calculo.presupuestos_validos < c.calculo.tramo.minimoPresupuestos
      ? `

COMPRA URGENTE: se envía con ${c.calculo.presupuestos_validos} presupuesto(s) en lugar de ${c.calculo.tramo.minimoPresupuestos}. Los aprobadores van a ver el motivo.`
      : '';
    if (!window.confirm(texto + avisoUrgente)) return;
    ejecutar(async () => {
      // Guarda primero la cotización y el motivo que estén en pantalla
      await api.patch(`/api/comparativos/${c.id}`, datosEnvio());
      return api.post(`/api/comparativos/${c.id}/enviar`);
    }, (res) => `Comparativo ${res.data.estado === 'APROBADO' ? 'aprobado' : 'enviado a aprobación'}.`);
  };

  const generarOrdenes = () => {
    let cuerpo = ocForm;
    if (porItem) {
      const asignaciones = pendientes
        .filter((i) => incluir[i.id] && asignacion[i.id])
        .map((i) => ({ item_id: i.id, presupuesto_id: Number(asignacion[i.id]) }));
      if (!asignaciones.length) return alert('Marcá al menos un ítem para emitir y elegí su proveedor.');
      const porProveedor = {};
      asignaciones.forEach((a) => {
        const nombre = c.presupuestos.find((p) => p.id === a.presupuesto_id)?.proveedor || '?';
        porProveedor[nombre] = (porProveedor[nombre] || 0) + 1;
      });
      const resumen = Object.entries(porProveedor).map(([n, k]) => `- ${n}: ${k} ítem${k === 1 ? '' : 's'}`).join('\n');
      const quedan = pendientes.length - asignaciones.length;
      if (!window.confirm(`Se genera una orden por proveedor:\n${resumen}${quedan ? `\n\nQuedan ${quedan} ítem(s) para emitir más adelante.` : ''}\n\n¿Continuar?`)) return;
      cuerpo = { ...ocForm, asignaciones };
    } else if (!window.confirm('Se genera la orden de compra al proveedor del presupuesto aprobado. ¿Continuar?')) return;
    ejecutar(() => api.post(`/api/comparativos/${c.id}/generar-ordenes`, cuerpo),
      (res) => `Órdenes generadas: ${res.data.ordenes.map((id) => `OC-${String(id).padStart(4, '0')}`).join(', ')}. Podés descargar los PDF desde Compras.`);
  };

  const eliminar = () => {
    if (!window.confirm(`¿Borrar ${refCC(c.id)}?`)) return;
    setTrabajando(true);
    api.delete(`/api/comparativos/${c.id}`).then(onVolver).catch((err) => { alert('Error: ' + errorDe(err)); setTrabajando(false); });
  };

  const hayUsd = c.presupuestos.some((p) => p.moneda === 'USD');

  return (
    <div style={styles.card}>
      <div style={styles.cabecera}>
        <h2 style={styles.header}><Scale size={24} /> {refCC(c.id)} <span style={colorEstado(c.estado)}>{c.estado}</span></h2>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button style={styles.btnSecundario} onClick={() => exportarCuadroPDF(c)}><Download size={16} /> PDF</button>
          <button style={styles.btnSecundario} onClick={onVolver}><ArrowLeft size={16} /> Volver</button>
        </div>
      </div>

      <div style={styles.infoSolicitudes}>
        {c.solicitudes.map((s) => (
          <span key={s.id} style={styles.chipSolicitud}>SC-{s.id} · {s.solicitante} · {s.area}{s.es_programada ? ' · programada' : ''}</span>
        ))}
        <span style={{ color: '#64748b', fontSize: '12px' }}>Armado por {c.creado_por_nombre} el {new Date(c.fecha_creacion).toLocaleDateString('es-AR')}</span>
      </div>

      {c.observacion_aprobacion && ['OBSERVADO', 'RECHAZADO'].includes(c.estado) && (
        <div style={c.estado === 'RECHAZADO' ? styles.alertaRoja : styles.alertaNaranja}>
          <strong>{c.estado === 'RECHAZADO' ? 'Motivo del rechazo:' : 'Observaciones del aprobador:'}</strong> {c.observacion_aprobacion}
          {c.estado === 'OBSERVADO' && <div style={{ marginTop: '4px' }}>Corregí lo necesario y volvé a enviarlo a aprobación.</div>}
        </div>
      )}

      {editable && (
        <button style={{ ...styles.btnPrimario, marginBottom: '12px' }} onClick={() => setPresupuesto(presupuestoVacio())} disabled={trabajando}>
          <Plus size={16} /> Cargar presupuesto
        </button>
      )}

      {presupuesto && (
        <FormularioPresupuesto
          comparativo={c}
          inicial={presupuesto}
          proveedores={proveedores}
          onCancelar={() => setPresupuesto(null)}
          onGuardado={() => { setPresupuesto(null); onRecargar(); }}
        />
      )}

      <CuadroComparativo
        comparativo={c}
        modo={editable && !trabajando ? 'comprador' : 'lectura'}
        onSugerir={sugerir}
        onEditarPresupuesto={editarPresupuesto}
        onEliminarPresupuesto={eliminarPresupuesto}
      />

      {editable && (
        <div style={styles.panelEnvio}>
          <div style={styles.grid2}>
            {hayUsd && (
              <div>
                <label style={styles.label}>Cotización del dólar (pesos por U$D)</label>
                <input style={styles.input} type="number" min="0" step="0.01" value={cotizacion} onChange={(e) => setCotizacion(e.target.value)} />
              </div>
            )}
            <div style={{ gridColumn: hayUsd ? 'auto' : '1 / -1' }}>
              <label style={styles.label}>Comentario para los aprobadores {c.calculo.sugerido_no_mas_barato ? '(obligatorio: el sugerido no es el más barato)' : '(opcional)'}</label>
              <textarea style={styles.textarea} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej: por qué sugerís ese presupuesto: plazo de entrega, calidad, proveedor habitual..." />
            </div>
          </div>
          {(c.calculo.tramo.minimoPresupuestos > 1 || urgente) && (
            <div style={styles.cajaUrgente}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '700', color: '#991b1b', cursor: 'pointer' }}>
                <input type="checkbox" checked={urgente} onChange={(e) => setUrgente(e.target.checked)} disabled={trabajando} />
                Compra urgente: enviar con menos de {c.calculo.tramo.minimoPresupuestos} presupuestos
              </label>
              {urgente && (
                <>
                  <div style={{ fontSize: '12px', color: '#7f1d1d', margin: '6px 0' }}>
                    Se puede enviar desde 1 presupuesto. La aprobación sigue siendo de {NOMBRE_INSTANCIA[c.calculo.tramo.instancia]}, que ve este motivo antes de decidir. Queda registrado en el historial.
                  </div>
                  <textarea style={styles.textarea} value={motivoUrgencia} onChange={(e) => setMotivoUrgencia(e.target.value)} placeholder="Motivo obligatorio: por qué no se pueden esperar más presupuestos" />
                </>
              )}
            </div>
          )}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '10px' }}>
            <button style={styles.btnSecundario} onClick={guardarDatos} disabled={trabajando}><Save size={16} /> Guardar</button>
            <button style={styles.btnPrimario} onClick={enviar} disabled={trabajando}><Send size={16} /> {c.estado === 'OBSERVADO' ? 'Reenviar a aprobación' : 'Enviar a aprobación'}</button>
            {c.estado === 'BORRADOR' && c.ronda === 1 && (
              <button style={{ ...styles.btnSecundario, color: '#dc2626' }} onClick={eliminar} disabled={trabajando}><Trash2 size={16} /> Borrar comparativo</button>
            )}
          </div>
          {c.calculo.errores.length > 0 && (
            <div style={styles.alertaNaranja}>
              <strong><AlertTriangle size={14} style={{ verticalAlign: 'middle' }} /> Antes de enviar:</strong>
              <ul style={{ margin: '6px 0 0', paddingLeft: '18px' }}>{c.calculo.errores.map((e) => <li key={e}>{e}</li>)}</ul>
            </div>
          )}
        </div>
      )}

      {c.estado === 'APROBADO' && (
        <div style={styles.panelEnvio}>
          <label style={styles.label}><ShoppingCart size={14} style={{ verticalAlign: 'middle' }} /> {porItem ? 'Emitir órdenes por ítem (compra prioritaria)' : 'Generar orden de compra del presupuesto aprobado'}</label>
          {porItem && (
            <div style={{ overflowX: 'auto', marginBottom: '10px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                <thead>
                  <tr>
                    <th style={styles.thItem}>Emitir</th>
                    <th style={styles.thItem}>Ítem</th>
                    <th style={styles.thItem}>Cant.</th>
                    <th style={styles.thItem}>Proveedor</th>
                  </tr>
                </thead>
                <tbody>
                  {c.items.map((i) => {
                    const yaEmitido = emitidos.includes(i.id);
                    const ofertas = ofertasDe(i.id);
                    return (
                      <tr key={i.id} style={yaEmitido ? { color: '#94a3b8' } : {}}>
                        <td style={styles.tdItem}>
                          <input type="checkbox" disabled={yaEmitido} checked={!yaEmitido && !!incluir[i.id]} onChange={(e) => setIncluir({ ...incluir, [i.id]: e.target.checked })} />
                        </td>
                        <td style={styles.tdItem}>{i.producto}{i.solicitud_id ? ` (SC-${i.solicitud_id})` : ''}</td>
                        <td style={styles.tdItem}>{i.cantidad}</td>
                        <td style={styles.tdItem}>
                          {yaEmitido ? (
                            <span>Emitido en OC-{String(i.orden_compra_id).padStart(4, '0')} · {c.presupuestos.find((p) => p.id === i.presupuesto_adjudicado_id)?.proveedor}</span>
                          ) : (
                            <select style={styles.input} value={asignacion[i.id] ?? ''} onChange={(e) => setAsignacion({ ...asignacion, [i.id]: Number(e.target.value) })}>
                              {c.presupuestos.filter((p) => ofertas[p.id]).map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.proveedor} · {pesos(ofertas[p.id].subtotal_pesos)}{c.calculo.items.find((ci) => ci.id === i.id)?.mejor_presupuesto_id === p.id ? ' (mejor precio)' : ''}
                                </option>
                              ))}
                            </select>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div style={{ fontSize: '12px', color: '#64748b', marginTop: '6px' }}>
                Se genera una orden por cada proveedor elegido. Los ítems sin marcar quedan para emitir más adelante, sin volver a aprobar.
                Aprobado hasta {pesos(c.monto_maximo ?? c.calculo.monto_maximo)}.
              </div>
            </div>
          )}
          <div style={styles.grid2}>
            <input style={styles.input} placeholder="Autoriza" value={ocForm.autoriza} onChange={(e) => setOcForm({ ...ocForm, autoriza: e.target.value })} />
            <select style={styles.input} value={ocForm.formaPago} onChange={(e) => setOcForm({ ...ocForm, formaPago: e.target.value })}>
              <option value="TRANSFERENCIA">TRANSFERENCIA</option>
              <option value="EFECTIVO">EFECTIVO</option>
              <option value="CHEQUE">CHEQUE</option>
              <option value="ECHEQ">ECHEQ</option>
            </select>
            <input style={styles.input} placeholder="Dirección de descarga" value={ocForm.direccionDescarga} onChange={(e) => setOcForm({ ...ocForm, direccionDescarga: e.target.value })} />
            <input style={styles.input} placeholder="Retira" value={ocForm.retira} onChange={(e) => setOcForm({ ...ocForm, retira: e.target.value })} />
            <textarea style={{ ...styles.textarea, gridColumn: '1 / -1' }} placeholder="Especificaciones (opcional)" value={ocForm.especificaciones} onChange={(e) => setOcForm({ ...ocForm, especificaciones: e.target.value })} />
          </div>
          <button style={{ ...styles.btnPrimario, marginTop: '10px' }} onClick={generarOrdenes} disabled={trabajando}><ShoppingCart size={16} /> {porItem ? 'Generar órdenes de los ítems marcados' : 'Generar orden de compra'}</button>
        </div>
      )}

      <HistorialDecisiones historial={c.historial} presupuestos={c.presupuestos} />
    </div>
  );
};

const FormularioPresupuesto = ({ comparativo: c, inicial, proveedores, onCancelar, onGuardado }) => {
  const [form, setForm] = useState(inicial);
  const [guardando, setGuardando] = useState(false);

  const precio = (itemId) => form.precios[itemId] || { precio_unitario: '', iva: '21%' };
  const cambiarPrecio = (itemId, campo, valor) =>
    setForm({ ...form, precios: { ...form.precios, [itemId]: { ...precio(itemId), [campo]: valor } } });

  const adjuntar = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_ADJUNTO_MB * 1024 * 1024) return alert(`El archivo supera ${MAX_ADJUNTO_MB} MB.`);
    const reader = new FileReader();
    reader.onload = () => setForm((f) => ({ ...f, adjunto: reader.result, adjunto_nombre: file.name }));
    reader.readAsDataURL(file);
  };

  const guardar = async (e) => {
    e.preventDefault();
    const precios = c.items
      .filter((i) => precio(i.id).precio_unitario !== '' && precio(i.id).precio_unitario != null)
      .map((i) => ({ comparativo_item_id: i.id, precio_unitario: Number(precio(i.id).precio_unitario), iva: precio(i.id).iva }));
    if (!precios.length) return alert('Cargá el precio de al menos un ítem (dejá vacío lo que el proveedor no cotiza).');
    const payload = {
      proveedor: form.proveedor, fecha: form.fecha || undefined, validez: form.validez, moneda: form.moneda,
      condicion_pago: form.condicion_pago, plazo_entrega: form.plazo_entrega, observaciones: form.observaciones, precios,
      ...(form.adjunto !== undefined ? { adjunto: form.adjunto || '', adjunto_nombre: form.adjunto_nombre } : {}),
    };
    setGuardando(true);
    try {
      if (form.id) await api.put(`/api/comparativos/${c.id}/presupuestos/${form.id}`, payload);
      else await api.post(`/api/comparativos/${c.id}/presupuestos`, payload);
      onGuardado();
    } catch (err) {
      alert('Error: ' + errorDe(err));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form onSubmit={guardar} style={styles.formPresupuesto}>
      <div style={styles.cabecera}>
        <strong>{form.id ? `Editar presupuesto de ${inicial.proveedor}` : 'Nuevo presupuesto'}</strong>
        <button type="button" style={styles.btnIcono} onClick={onCancelar}><X size={16} /></button>
      </div>
      <div style={styles.grid3}>
        <div>
          <label style={styles.label}>Proveedor</label>
          <input style={styles.input} list="lista-proveedores" required value={form.proveedor} onChange={(e) => setForm({ ...form, proveedor: e.target.value })} />
          <datalist id="lista-proveedores">{proveedores.map((p) => <option key={p.id} value={p.nombre} />)}</datalist>
        </div>
        <div>
          <label style={styles.label}>Fecha</label>
          <input style={styles.input} type="date" value={form.fecha} onChange={(e) => setForm({ ...form, fecha: e.target.value })} />
        </div>
        <div>
          <label style={styles.label}>Moneda</label>
          <select style={styles.input} value={form.moneda} onChange={(e) => setForm({ ...form, moneda: e.target.value })}>
            <option value="PESOS">Pesos</option>
            <option value="USD">Dólares</option>
          </select>
        </div>
        <div>
          <label style={styles.label}>Condición de pago</label>
          <input style={styles.input} value={form.condicion_pago} onChange={(e) => setForm({ ...form, condicion_pago: e.target.value })} placeholder="Ej: 30 días" />
        </div>
        <div>
          <label style={styles.label}>Plazo de entrega</label>
          <input style={styles.input} value={form.plazo_entrega} onChange={(e) => setForm({ ...form, plazo_entrega: e.target.value })} placeholder="Ej: 5 días hábiles" />
        </div>
        <div>
          <label style={styles.label}>Validez</label>
          <input style={styles.input} value={form.validez} onChange={(e) => setForm({ ...form, validez: e.target.value })} placeholder="Ej: 15 días" />
        </div>
        <div style={{ gridColumn: '1 / -1' }}>
          <label style={styles.label}>Observaciones</label>
          <input style={styles.input} value={form.observaciones} onChange={(e) => setForm({ ...form, observaciones: e.target.value })} />
        </div>
        <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <label style={styles.btnArchivo}>
            <Paperclip size={14} /> Adjuntar presupuesto (PDF o foto)
            <input type="file" accept="application/pdf,image/*" onChange={adjuntar} style={{ display: 'none' }} />
          </label>
          {form.adjunto ? <span style={{ fontSize: '12px' }}>{form.adjunto_nombre}</span>
            : form.adjunto === undefined && inicial.adjunto_nombre ? <span style={{ fontSize: '12px' }}>Adjunto actual: {inicial.adjunto_nombre}</span>
            : <span style={{ fontSize: '12px', color: '#94a3b8' }}>Sin adjunto</span>}
          {(form.adjunto || (form.adjunto === undefined && inicial.adjunto_nombre)) && (
            <button type="button" style={styles.btnMiniTexto} onClick={() => setForm({ ...form, adjunto: '', adjunto_nombre: '' })}>Quitar</button>
          )}
        </div>
      </div>

      <label style={{ ...styles.label, marginTop: '12px' }}>Precios unitarios sin IVA ({form.moneda === 'USD' ? 'U$D' : '$'}). Dejá vacío lo que no cotiza.</label>
      {c.items.map((i) => (
        <div key={i.id} style={styles.filaItem}>
          <span style={{ flex: 4, fontSize: '13px' }}>{i.producto} <span style={{ color: '#64748b' }}>x {i.cantidad}</span></span>
          <input style={{ ...styles.input, flex: 1.5 }} type="number" min="0" step="0.01" placeholder="Precio unit." value={precio(i.id).precio_unitario} onChange={(e) => cambiarPrecio(i.id, 'precio_unitario', e.target.value)} />
          <select style={{ ...styles.input, flex: 1 }} value={precio(i.id).iva} onChange={(e) => cambiarPrecio(i.id, 'iva', e.target.value)}>
            {IVAS.map((iva) => <option key={iva} value={iva}>IVA {iva}</option>)}
          </select>
        </div>
      ))}
      <button type="submit" style={{ ...styles.btnPrimario, marginTop: '10px' }} disabled={guardando}><Save size={16} /> {guardando ? 'Guardando...' : 'Guardar presupuesto'}</button>
    </form>
  );
};

const styles = {
  thItem: { textAlign: 'left', padding: '6px 8px', borderBottom: '2px solid #e2e8f0', color: '#475569', fontSize: '12px' },
  tdItem: { padding: '6px 8px', borderBottom: '1px solid #f1f5f9', verticalAlign: 'middle' },
  container: { padding: '20px 10px', backgroundColor: '#f1f5f9', minHeight: '100vh', boxSizing: 'border-box' },
  card: { background: 'white', borderRadius: '12px', padding: '24px', maxWidth: '1150px', margin: '0 auto 22px', boxShadow: '0 8px 18px rgba(15,23,42,0.08)' },
  cabecera: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' },
  header: { display: 'flex', alignItems: 'center', gap: '10px', color: '#0f172a', margin: 0, fontSize: '22px', fontWeight: '800', flexWrap: 'wrap' },
  ayuda: { fontSize: '12px', color: '#64748b', margin: '0 0 12px' },
  tabla: { width: '100%', borderCollapse: 'collapse', minWidth: '760px' },
  th: { textAlign: 'left', padding: '12px', borderBottom: '2px solid #e2e8f0', color: '#64748b', fontSize: '12px', textTransform: 'uppercase' },
  td: { padding: '12px', borderBottom: '1px solid #f1f5f9', fontSize: '14px', color: '#1e293b' },
  vacio: { padding: '20px', textAlign: 'center', color: '#94a3b8' },
  label: { display: 'block', fontSize: '11px', fontWeight: '800', color: '#475569', textTransform: 'uppercase', marginBottom: '6px' },
  input: { width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', boxSizing: 'border-box', background: 'white' },
  textarea: { width: '100%', minHeight: '60px', padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', boxSizing: 'border-box', resize: 'vertical' },
  btnPrimario: { display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#0f172a', color: 'white', border: 'none', borderRadius: '8px', padding: '10px 14px', fontWeight: '800', cursor: 'pointer' },
  btnSecundario: { display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'white', color: '#0f172a', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '9px 12px', fontWeight: '700', cursor: 'pointer' },
  btnIcono: { background: '#f1f5f9', border: 'none', borderRadius: '8px', padding: '8px', cursor: 'pointer', color: '#475569' },
  btnAgregar: { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', width: '100%', background: '#f8fafc', border: '1px dashed #cbd5e1', padding: '9px', borderRadius: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: '600', color: '#64748b' },
  btnArchivo: { display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 12px', borderRadius: '8px', border: '1px dashed #94a3b8', background: '#f8fafc', cursor: 'pointer', fontSize: '13px', fontWeight: '700', color: '#475569' },
  btnMiniTexto: { border: 'none', background: '#fee2e2', color: '#b91c1c', borderRadius: '6px', padding: '4px 8px', fontSize: '12px', cursor: 'pointer' },
  listaSolicitudes: { maxHeight: '260px', overflowY: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' },
  filaSolicitud: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px', padding: '9px 12px', borderBottom: '1px solid #f1f5f9', fontSize: '13px', cursor: 'pointer' },
  filaMarcada: { background: '#e0f2fe' },
  filaItem: { display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' },
  badgeMonto: { background: '#f1f5f9', color: '#475569', borderRadius: '6px', padding: '2px 8px', fontSize: '11px', fontWeight: '700' },
  badgeParcial: { background: '#fef3c7', color: '#92400e', borderRadius: '6px', padding: '2px 8px', fontSize: '11px', fontWeight: '800' },
  badgeSc: { background: '#e0f2fe', color: '#0369a1', borderRadius: '6px', padding: '4px 8px', fontSize: '11px', fontWeight: '800' },
  check: { display: 'flex', alignItems: 'center', gap: '8px', marginTop: '14px', fontSize: '13px', fontWeight: '700', color: '#334155' },
  infoSolicitudes: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', marginBottom: '14px' },
  chipSolicitud: { background: '#e0f2fe', color: '#0369a1', borderRadius: '8px', padding: '4px 10px', fontSize: '12px', fontWeight: '700' },
  formPresupuesto: { background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '16px', marginBottom: '16px' },
  grid2: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '10px' },
  grid3: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' },
  panelEnvio: { marginTop: '18px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '16px' },
  badgeEliminado: { display: 'inline-block', marginTop: '4px', background: '#fee2e2', color: '#b91c1c', borderRadius: '6px', padding: '1px 6px', fontSize: '10px', fontWeight: '800' },
  btnEliminar: { background: '#fff1f2', border: '1px solid #fecdd3', color: '#e11d48', borderRadius: '6px', padding: '6px', cursor: 'pointer', display: 'inline-flex' },
  btnRestaurar: { background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#047857', borderRadius: '6px', padding: '6px', cursor: 'pointer', display: 'inline-flex' },
  cajaUrgente: { marginTop: '12px', padding: '10px 14px', borderRadius: '8px', background: '#fef2f2', border: '1px solid #fca5a5' },
  alertaNaranja: { marginTop: '10px', marginBottom: '10px', background: '#fff7ed', border: '1px solid #fed7aa', color: '#9a3412', borderRadius: '8px', padding: '10px 12px', fontSize: '13px' },
  alertaRoja: { marginBottom: '10px', background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', borderRadius: '8px', padding: '10px 12px', fontSize: '13px' },
};

export default Comparativos;
