import React, { useEffect, useState, useCallback } from 'react';
import api from './api';
import { Stamp, CheckCircle, XCircle, MessageSquare, Download, ArrowLeft, Link as LinkIcon, Scale, FileText } from 'lucide-react';
import CuadroComparativo, { HistorialDecisiones, exportarCuadroPDF, refCC, pesos, NOMBRE_INSTANCIA, colorEstado } from './CuadroComparativo';

const errorDe = (err) => {
  const m = err.response?.data?.message;
  return Array.isArray(m) ? m.join(' ') : m || err.message;
};

const itemsDe = (s) => {
  try {
    const lista = typeof s.items === 'string' ? JSON.parse(s.items) : s.items;
    return Array.isArray(lista) ? lista : [];
  } catch (e) {
    return [];
  }
};

// Bandeja de Coordinadores de compras y Directorio: factibilidades de
// solicitudes de más de $1.000.000 y cuadros comparativos a aprobar.
const Aprobaciones = ({ user }) => {
  const [pendientes, setPendientes] = useState({ solicitudes: [], comparativos: [] });
  const [config, setConfig] = useState(null);
  const [abierto, setAbierto] = useState(null); // detalle de comparativo
  const [seleccion, setSeleccion] = useState(null); // presupuesto elegido para aprobar
  const [cargando, setCargando] = useState(true);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const [p, cfg] = await Promise.all([
        api.get('/api/aprobaciones/pendientes'),
        api.get('/api/aprobaciones/configuracion'),
      ]);
      setPendientes(p.data);
      setConfig(cfg.data);
    } catch (err) {
      alert('No se pudieron cargar las aprobaciones: ' + errorDe(err));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const abrirComparativo = async (id) => {
    try {
      const res = await api.get(`/api/comparativos/${id}`);
      setAbierto(res.data);
      // Arranca marcado el sugerido por el comprador (se puede cambiar)
      setSeleccion(res.data.presupuesto_sugerido_id || null);
    } catch (err) {
      alert('No se pudo abrir el comparativo: ' + errorDe(err));
    }
  };

  const alDecidir = () => { setAbierto(null); cargar(); };

  const roles = [user?.es_coordinador_compras && 'Coordinador de compras', user?.es_directorio && 'Directorio'].filter(Boolean).join(' y ');

  if (abierto) {
    return (
      <div style={styles.container}>
        <div style={styles.card}>
          <div style={styles.cabecera}>
            <h2 style={styles.header}><Scale size={24} /> {refCC(abierto.id)} <span style={colorEstado(abierto.estado)}>{abierto.estado}</span></h2>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button style={styles.btnSecundario} onClick={() => exportarCuadroPDF(abierto)}><Download size={16} /> PDF</button>
              <button style={styles.btnSecundario} onClick={() => setAbierto(null)}><ArrowLeft size={16} /> Volver</button>
            </div>
          </div>
          <div style={styles.chips}>
            {abierto.solicitudes.map((s) => (
              <span key={s.id} style={styles.chip}>SC-{s.id} · {s.solicitante} · {s.area}</span>
            ))}
            <span style={{ fontSize: '12px', color: '#64748b' }}>Armado por {abierto.creado_por_nombre}</span>
          </div>
          {abierto.solicitudes.map((s) => s.justificacion && (
            <div key={s.id} style={styles.justificacion}><strong>Justificación SC-{s.id}:</strong> {s.justificacion}</div>
          ))}
          <p style={styles.ayuda}>
            Elegí en el cuadro el presupuesto que aprobás (marcá "Aprobar este" en su columna). También podés observarlo para que el comprador lo corrija, o rechazarlo.
          </p>
          <CuadroComparativo comparativo={abierto} modo="aprobador" seleccion={seleccion} onSeleccionar={setSeleccion} />
          <HistorialDecisiones historial={abierto.historial} presupuestos={abierto.presupuestos} />
          <PanelDecision
            tipo="COMPARATIVO"
            referenciaId={abierto.id}
            esPropia={!user?.es_directorio && abierto.solicitudes.some((s) => s.usuario_id === user?.id)}
            porItem={!!abierto.calculo.por_item}
            montoMaximo={abierto.monto_maximo ?? abierto.calculo.monto_maximo}
            presupuesto={abierto.presupuestos.find((p) => p.id === seleccion)}
            totalPresupuesto={seleccion ? abierto.calculo.totales_presupuestos[seleccion]?.total_pesos : null}
            onDecidido={alDecidir}
          />
        </div>
      </div>
    );
  }

  const total = pendientes.solicitudes.length + pendientes.comparativos.length;

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <h2 style={styles.header}><Stamp size={26} /> Mis aprobaciones</h2>
        <p style={styles.ayuda}>
          Estás habilitado como <strong>{roles}</strong>.
          {config && <> Regla del Directorio: <strong>{{ UNO: 'alcanza con uno', UNANIMIDAD: 'unanimidad' }[config.regla_directorio] || 'mayoría'}</strong> ({config.directorio.join(', ')}). Coordinadores: {config.coordinadores.join(', ')} (alcanza con uno).</>}
        </p>
        {cargando ? <div style={styles.vacio}>Cargando...</div> : total === 0 && <div style={styles.vacio}>No tenés aprobaciones pendientes.</div>}
      </div>

      {pendientes.solicitudes.length > 0 && (
        <div style={styles.card}>
          <h3 style={styles.subheader}><FileText size={20} /> Factibilidad de compras de más de $1.000.000</h3>
          <p style={styles.ayuda}>OK del Directorio antes de pedir presupuestos.</p>
          {pendientes.solicitudes.map((s) => (
            <div key={s.id} style={styles.tarjeta}>
              <div style={styles.cabecera}>
                <strong>SC-{s.id} · {s.area} · {s.solicitante}</strong>
                <span style={{ fontSize: '12px', color: '#64748b' }}>Prioridad {s.urgencia} · {new Date(s.fecha_creacion).toLocaleDateString('es-AR')} · ronda {s.ronda_aprobacion}</span>
              </div>
              <ul style={styles.listaItems}>
                {itemsDe(s).map((i, k) => <li key={k}><strong>{i.cantidad}x</strong> {i.producto}</li>)}
              </ul>
              <div style={styles.justificacion}><strong>Justificación:</strong> {s.justificacion || 'Sin justificación.'}</div>
              {s.link_referencia && (
                <a href={s.link_referencia} target="_blank" rel="noreferrer" style={styles.link}><LinkIcon size={13} /> Ver referencia</a>
              )}
              {s.observacion_aprobacion && <div style={styles.alertaNaranja}><strong>Observación de la ronda anterior:</strong> {s.observacion_aprobacion}</div>}
              <PanelDecision tipo="SOLICITUD" referenciaId={s.id} onDecidido={alDecidir} />
            </div>
          ))}
        </div>
      )}

      {pendientes.comparativos.length > 0 && (
        <div style={styles.card}>
          <h3 style={styles.subheader}><Scale size={20} /> Cuadros comparativos</h3>
          <div style={{ overflowX: 'auto' }}>
            <table style={styles.tabla}>
              <thead>
                <tr>
                  <th style={styles.th}>Nº</th>
                  <th style={styles.th}>Solicitudes</th>
                  <th style={styles.th}>Presupuesto más caro</th>
                  <th style={styles.th}>Instancia</th>
                  <th style={styles.th}>Enviado</th>
                  <th style={styles.th}></th>
                </tr>
              </thead>
              <tbody>
                {pendientes.comparativos.map((c) => (
                  <tr key={c.id}>
                    <td style={{ ...styles.td, fontWeight: '800' }}>{refCC(c.id)}</td>
                    <td style={styles.td}>{c.solicitudes.map((s) => `SC-${s.id} (${s.solicitante})`).join(', ')}</td>
                    <td style={styles.td}>{pesos(c.monto_maximo)}</td>
                    <td style={styles.td}>{NOMBRE_INSTANCIA[c.instancia]}</td>
                    <td style={styles.td}>{c.fecha_envio ? new Date(c.fecha_envio).toLocaleDateString('es-AR') : '-'}</td>
                    <td style={styles.td}><button style={styles.btnPrimario} onClick={() => abrirComparativo(c.id)}>Revisar</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

const PanelDecision = ({ tipo, referenciaId, presupuesto, totalPresupuesto, esPropia, porItem, montoMaximo, onDecidido }) => {
  const [comentario, setComentario] = useState('');
  const [enviando, setEnviando] = useState(false);
  const esComparativo = tipo === 'COMPARATIVO';
  // Prioritaria: se aprueba el cuadro completo, sin elegir un presupuesto
  const eligePresupuesto = esComparativo && !porItem;

  const decidir = async (decision) => {
    if (decision === 'APROBAR' && eligePresupuesto && !presupuesto) {
      return alert('Elegí en el cuadro qué presupuesto aprobás.');
    }
    if (decision !== 'APROBAR' && !comentario.trim()) {
      return alert(decision === 'RECHAZAR' ? 'Indicá el motivo del rechazo.' : 'Indicá las observaciones para el comprador.');
    }
    const textos = {
      APROBAR: porItem
        ? `aprobar el cuadro completo hasta ${pesos(montoMaximo)} (el comprador emite las órdenes eligiendo el proveedor de cada ítem)`
        : esComparativo ? `aprobar el presupuesto de ${presupuesto?.proveedor} (${pesos(totalPresupuesto)})` : 'aprobar',
      RECHAZAR: 'rechazar',
      OBSERVAR: 'observar (vuelve al comprador)',
    };
    if (!window.confirm(`¿Confirmás ${textos[decision]}?`)) return;
    setEnviando(true);
    try {
      const res = await api.post('/api/aprobaciones', {
        tipo,
        referencia_id: referenciaId,
        decision,
        comentario: comentario.trim() || undefined,
        ...(eligePresupuesto && decision === 'APROBAR' ? { presupuesto_id: presupuesto.id } : {}),
      });
      const r = res.data.resultado;
      alert(r === 'PENDIENTE'
        ? 'Tu decisión quedó registrada. Falta la de otros integrantes.'
        : `Tu decisión quedó registrada. El trámite quedó ${r}.`);
      onDecidido();
    } catch (err) {
      alert('Error: ' + errorDe(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div style={styles.panelDecision}>
      {esPropia && (
        <div style={styles.alertaNaranja}>
          Incluye una solicitud tuya: no podés aprobarla, la tiene que aprobar otro aprobador. Sí podés observarla o rechazarla.
        </div>
      )}
      {porItem && !esPropia && (
        <div style={styles.eleccion}>
          <strong>Compra prioritaria:</strong> aprobás el cuadro completo una sola vez, hasta {pesos(montoMaximo)} con IVA
          (suma del precio más alto de cada ítem). Después el comprador emite las órdenes eligiendo el proveedor de cada ítem.
        </div>
      )}
      {eligePresupuesto && !esPropia && (
        <div style={presupuesto ? styles.eleccion : styles.sinEleccion}>
          {presupuesto
            ? <>Presupuesto elegido: <strong>{presupuesto.proveedor}</strong> · {pesos(totalPresupuesto)} con IVA</>
            : 'Todavía no elegiste un presupuesto en el cuadro (necesario para aprobar).'}
        </div>
      )}
      <textarea
        style={styles.textarea}
        placeholder="Comentario (obligatorio para rechazar u observar)"
        value={comentario}
        onChange={(e) => setComentario(e.target.value)}
      />
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
        {!esPropia && (
          <button style={{ ...styles.btnDecision, background: '#16a34a' }} disabled={enviando} onClick={() => decidir('APROBAR')}>
            <CheckCircle size={16} /> {porItem ? 'Aprobar cuadro completo' : esComparativo && presupuesto ? `Aprobar ${presupuesto.proveedor}` : 'Aprobar'}
          </button>
        )}
        <button style={{ ...styles.btnDecision, background: '#ea580c' }} disabled={enviando} onClick={() => decidir('OBSERVAR')}><MessageSquare size={16} /> Observar</button>
        <button style={{ ...styles.btnDecision, background: '#dc2626' }} disabled={enviando} onClick={() => decidir('RECHAZAR')}><XCircle size={16} /> Rechazar</button>
      </div>
    </div>
  );
};

const styles = {
  container: { padding: '20px 10px', backgroundColor: '#f1f5f9', minHeight: '100vh', boxSizing: 'border-box' },
  card: { background: 'white', borderRadius: '12px', padding: '24px', maxWidth: '1150px', margin: '0 auto 22px', boxShadow: '0 8px 18px rgba(15,23,42,0.08)' },
  cabecera: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' },
  header: { display: 'flex', alignItems: 'center', gap: '10px', color: '#0f172a', margin: '0 0 8px', fontSize: '22px', fontWeight: '800', flexWrap: 'wrap' },
  subheader: { display: 'flex', alignItems: 'center', gap: '8px', color: '#0f172a', margin: '0 0 6px', fontSize: '17px', fontWeight: '800' },
  ayuda: { fontSize: '13px', color: '#64748b', margin: '0 0 10px' },
  vacio: { padding: '20px', textAlign: 'center', color: '#94a3b8' },
  tarjeta: { border: '1px solid #e2e8f0', borderRadius: '10px', padding: '16px', marginBottom: '14px' },
  listaItems: { margin: '6px 0', paddingLeft: '20px', fontSize: '14px', color: '#334155' },
  justificacion: { background: '#f8fafc', borderRadius: '8px', padding: '8px 12px', fontSize: '13px', color: '#334155', margin: '6px 0' },
  link: { display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '13px', color: '#2563eb', fontWeight: '600' },
  chips: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', marginBottom: '10px' },
  chip: { background: '#e0f2fe', color: '#0369a1', borderRadius: '8px', padding: '4px 10px', fontSize: '12px', fontWeight: '700' },
  tabla: { width: '100%', borderCollapse: 'collapse', minWidth: '700px' },
  th: { textAlign: 'left', padding: '12px', borderBottom: '2px solid #e2e8f0', color: '#64748b', fontSize: '12px', textTransform: 'uppercase' },
  td: { padding: '12px', borderBottom: '1px solid #f1f5f9', fontSize: '14px', color: '#1e293b' },
  eleccion: { marginBottom: '8px', background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e3a8a', borderRadius: '8px', padding: '8px 12px', fontSize: '13px' },
  sinEleccion: { marginBottom: '8px', background: '#fff7ed', border: '1px solid #fed7aa', color: '#9a3412', borderRadius: '8px', padding: '8px 12px', fontSize: '13px' },
  panelDecision: { marginTop: '14px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '12px' },
  textarea: { width: '100%', minHeight: '60px', padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', boxSizing: 'border-box', resize: 'vertical' },
  btnDecision: { display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'white', border: 'none', borderRadius: '8px', padding: '10px 16px', fontWeight: '800', cursor: 'pointer' },
  btnPrimario: { display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#0f172a', color: 'white', border: 'none', borderRadius: '8px', padding: '8px 12px', fontWeight: '800', cursor: 'pointer' },
  btnSecundario: { display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'white', color: '#0f172a', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '9px 12px', fontWeight: '700', cursor: 'pointer' },
  alertaNaranja: { margin: '8px 0', background: '#fff7ed', border: '1px solid #fed7aa', color: '#9a3412', borderRadius: '8px', padding: '8px 12px', fontSize: '13px' },
};

export default Aprobaciones;
