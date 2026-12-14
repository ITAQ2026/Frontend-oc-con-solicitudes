import React, { useCallback, useEffect, useState } from 'react';
import api from './api';
import { History, Search, ChevronLeft, ChevronRight, X } from 'lucide-react';

// Historial de acciones del sistema. Solo lo ve la cuenta de IT.

const ENTIDADES = {
  SOLICITUD: { nombre: 'Solicitud', prefijo: 'SC' },
  ORDEN_COMPRA: { nombre: 'Orden de compra', prefijo: 'OC' },
  FACTURA: { nombre: 'Factura', prefijo: 'FAC' },
  COMPARATIVO: { nombre: 'Cuadro comparativo', prefijo: 'CC' },
  ORDEN_PAGO: { nombre: 'Orden de pago', prefijo: 'OP' },
  RECIBO: { nombre: 'Recibo', prefijo: 'REC' },
  PROVEEDOR: { nombre: 'Proveedor', prefijo: 'PROV' },
  USUARIO: { nombre: 'Usuario', prefijo: 'US' },
  SESION: { nombre: 'Inicio de sesión', prefijo: 'US' },
  CONFIGURACION: { nombre: 'Configuración', prefijo: '' },
};

const FILTROS_VACIOS = { entidad: '', numero: '', usuario: '', texto: '', resultado: '', desde: '', hasta: '' };

const referencia = (r) => {
  if (!r.entidad_id) return ENTIDADES[r.entidad]?.nombre || r.entidad || '—';
  const prefijo = ENTIDADES[r.entidad]?.prefijo || r.entidad;
  return `${prefijo}-${String(r.entidad_id).padStart(4, '0')}`;
};

const fechaHora = (f) =>
  new Date(f).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });

export default function Auditoria() {
  const [filtros, setFiltros] = useState(FILTROS_VACIOS);
  const [aplicados, setAplicados] = useState(FILTROS_VACIOS);
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState({ registros: [], total: 0, por_pagina: 50 });
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [abierto, setAbierto] = useState(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const numero = String(aplicados.numero).replace(/\D/g, '');
      const res = await api.get('/api/auditoria', {
        params: {
          entidad: aplicados.entidad || undefined,
          entidad_id: numero || undefined,
          usuario: aplicados.usuario || undefined,
          texto: aplicados.texto || undefined,
          resultado: aplicados.resultado || undefined,
          desde: aplicados.desde || undefined,
          hasta: aplicados.hasta || undefined,
          pagina,
        },
      });
      setDatos(res.data);
    } catch (e) {
      setError(e.response?.status === 404 ? 'No tenés acceso al historial.' : 'No se pudo cargar el historial.');
    } finally {
      setCargando(false);
    }
  }, [aplicados, pagina]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const buscar = (e) => {
    e.preventDefault();
    setPagina(1);
    setAplicados(filtros);
  };

  const limpiar = () => {
    setFiltros(FILTROS_VACIOS);
    setAplicados(FILTROS_VACIOS);
    setPagina(1);
  };

  // Click en la referencia: muestra todo el historial de ese registro
  const verRegistro = (r) => {
    if (!r.entidad || !r.entidad_id) return;
    const nuevos = { ...FILTROS_VACIOS, entidad: r.entidad, numero: String(r.entidad_id) };
    setFiltros(nuevos);
    setAplicados(nuevos);
    setPagina(1);
  };

  const cambio = (campo) => (e) => setFiltros({ ...filtros, [campo]: e.target.value });
  const paginas = Math.max(1, Math.ceil(datos.total / datos.por_pagina));

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <h2 style={styles.header}><History size={24} /> Historial del sistema</h2>
        <p style={styles.ayuda}>
          Quién hizo cada acción y cuándo: creación de solicitudes, cambios de estado, órdenes de compra, facturas, comparativos,
          aprobaciones e inicios de sesión. Los registros marcados como <span style={styles.badgeReconstruido}>reconstruido</span> son
          anteriores a este historial y se armaron con los datos que ya guardaba el sistema.
        </p>

        <form onSubmit={buscar} style={styles.filtros}>
          <label style={styles.campo}>
            Tipo
            <select value={filtros.entidad} onChange={cambio('entidad')} style={styles.input}>
              <option value="">Todos</option>
              {Object.entries(ENTIDADES).map(([clave, e]) => (
                <option key={clave} value={clave}>{e.nombre}</option>
              ))}
            </select>
          </label>
          <label style={styles.campo}>
            Número
            <input value={filtros.numero} onChange={cambio('numero')} placeholder="Ej: SC-285 o 285" style={styles.input} />
          </label>
          <label style={styles.campo}>
            Usuario
            <input value={filtros.usuario} onChange={cambio('usuario')} placeholder="Nombre o email" style={styles.input} />
          </label>
          <label style={styles.campo}>
            Texto
            <input value={filtros.texto} onChange={cambio('texto')} placeholder="Ej: monitor, COMPRADO" style={styles.input} />
          </label>
          <label style={styles.campo}>
            Resultado
            <select value={filtros.resultado} onChange={cambio('resultado')} style={styles.input}>
              <option value="">Todos</option>
              <option value="OK">Realizadas</option>
              <option value="ERROR">Rechazadas por el sistema</option>
            </select>
          </label>
          <label style={styles.campo}>
            Desde
            <input type="date" value={filtros.desde} onChange={cambio('desde')} style={styles.input} />
          </label>
          <label style={styles.campo}>
            Hasta
            <input type="date" value={filtros.hasta} onChange={cambio('hasta')} style={styles.input} />
          </label>
          <div style={styles.botones}>
            <button type="submit" style={styles.btnPrimario}><Search size={16} /> Buscar</button>
            <button type="button" onClick={limpiar} style={styles.btnSecundario}><X size={16} /> Limpiar</button>
          </div>
        </form>

        {error && <div style={styles.alerta}>{error}</div>}

        <div style={styles.resumen}>
          {cargando ? 'Cargando…' : `${datos.total} registro${datos.total === 1 ? '' : 's'}`}
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={styles.tabla}>
            <thead>
              <tr>
                <th style={styles.th}>Fecha</th>
                <th style={styles.th}>Usuario</th>
                <th style={styles.th}>Registro</th>
                <th style={styles.th}>Acción</th>
                <th style={styles.th}>Resultado</th>
              </tr>
            </thead>
            <tbody>
              {datos.registros.map((r) => {
                const reconstruido = r.detalle?.reconstruido;
                const cambios = r.detalle?.cambios || [];
                const tieneDetalle = r.detalle && Object.keys(r.detalle).some((k) => k !== 'reconstruido' && k !== 'cambios');
                return (
                  <React.Fragment key={r.id}>
                    <tr>
                      <td style={{ ...styles.td, whiteSpace: 'nowrap' }}>{fechaHora(r.fecha)}</td>
                      <td style={styles.td}>
                        <div style={{ fontWeight: 700 }}>{r.usuario_nombre || r.usuario_email || 'Sin dato'}</div>
                        {r.usuario_nombre && r.usuario_email && <div style={styles.secundario}>{r.usuario_email}</div>}
                      </td>
                      <td style={styles.td}>
                        {r.entidad_id ? (
                          <button type="button" onClick={() => verRegistro(r)} style={styles.ref} title="Ver todo el historial de este registro">
                            {referencia(r)}
                          </button>
                        ) : (
                          <span style={styles.secundario}>{referencia(r)}</span>
                        )}
                      </td>
                      <td style={styles.td}>
                        <div>
                          {r.accion} {reconstruido && <span style={styles.badgeReconstruido}>reconstruido</span>}
                        </div>
                        {cambios.length > 0 && (
                          <ul style={styles.cambios}>
                            {cambios.map((c, i) => <li key={i}>{c}</li>)}
                          </ul>
                        )}
                        {r.detalle?.origen && (
                          <div style={styles.secundario}>
                            Por: {r.detalle.origen.accion}
                            {r.detalle.origen.entidad_id ? ` (${referencia({ entidad: r.detalle.origen.entidad, entidad_id: r.detalle.origen.entidad_id })})` : ''}
                          </div>
                        )}
                        {tieneDetalle && (
                          <button type="button" onClick={() => setAbierto(abierto === r.id ? null : r.id)} style={styles.linkBtn}>
                            {abierto === r.id ? 'Ocultar datos' : 'Ver datos'}
                          </button>
                        )}
                      </td>
                      <td style={styles.td}>
                        {r.resultado === 'ERROR' ? (
                          <>
                            <span style={{ ...styles.badge, background: '#fee2e2', color: '#b91c1c' }}>Rechazada</span>
                            <div style={{ ...styles.secundario, color: '#b91c1c' }}>{r.error}</div>
                          </>
                        ) : (
                          <span style={{ ...styles.badge, background: '#dcfce7', color: '#15803d' }}>OK</span>
                        )}
                      </td>
                    </tr>
                    {abierto === r.id && (
                      <tr>
                        <td colSpan={5} style={{ ...styles.td, background: '#f8fafc' }}>
                          <pre style={styles.pre}>{JSON.stringify(r.detalle, null, 2)}</pre>
                          {r.ruta && <div style={styles.secundario}>{r.ruta}{r.ip ? ` · IP ${r.ip}` : ''}</div>}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
              {!cargando && datos.registros.length === 0 && (
                <tr><td colSpan={5} style={styles.vacio}>No hay registros con esos filtros.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        {paginas > 1 && (
          <div style={styles.paginacion}>
            <button type="button" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)} style={styles.btnSecundario}><ChevronLeft size={16} /> Anterior</button>
            <span>Página {pagina} de {paginas}</span>
            <button type="button" disabled={pagina >= paginas} onClick={() => setPagina(pagina + 1)} style={styles.btnSecundario}>Siguiente <ChevronRight size={16} /></button>
          </div>
        )}
      </div>
    </div>
  );
}

const styles = {
  container: { padding: '20px 10px', backgroundColor: '#f1f5f9', minHeight: '100vh', boxSizing: 'border-box' },
  card: { background: 'white', borderRadius: '12px', padding: '24px', maxWidth: '1250px', margin: '0 auto 22px', boxShadow: '0 8px 18px rgba(15,23,42,0.08)' },
  header: { display: 'flex', alignItems: 'center', gap: '10px', color: '#0f172a', margin: '0 0 8px', fontSize: '22px', fontWeight: '800' },
  ayuda: { fontSize: '13px', color: '#64748b', margin: '0 0 14px', lineHeight: 1.6 },
  filtros: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px', alignItems: 'end', marginBottom: '14px' },
  campo: { display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', fontWeight: '700', color: '#475569' },
  input: { padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', boxSizing: 'border-box', width: '100%' },
  botones: { display: 'flex', gap: '8px', flexWrap: 'wrap' },
  btnPrimario: { display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#0f172a', color: 'white', border: 'none', borderRadius: '8px', padding: '9px 14px', fontWeight: '800', cursor: 'pointer' },
  btnSecundario: { display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'white', color: '#0f172a', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '8px 12px', fontWeight: '700', cursor: 'pointer' },
  alerta: { margin: '8px 0', background: '#fee2e2', border: '1px solid #fecaca', color: '#b91c1c', borderRadius: '8px', padding: '8px 12px', fontSize: '13px' },
  resumen: { fontSize: '13px', color: '#64748b', margin: '4px 0 8px' },
  tabla: { width: '100%', borderCollapse: 'collapse', minWidth: '820px' },
  th: { textAlign: 'left', padding: '10px 12px', borderBottom: '2px solid #e2e8f0', color: '#64748b', fontSize: '12px', textTransform: 'uppercase' },
  td: { padding: '10px 12px', borderBottom: '1px solid #f1f5f9', fontSize: '14px', color: '#1e293b', verticalAlign: 'top' },
  secundario: { fontSize: '12px', color: '#64748b', marginTop: '2px' },
  ref: { background: '#e0f2fe', color: '#0369a1', border: 'none', borderRadius: '6px', padding: '3px 8px', fontWeight: '800', cursor: 'pointer', fontSize: '13px' },
  cambios: { margin: '4px 0 0', paddingLeft: '18px', fontSize: '13px', color: '#334155' },
  linkBtn: { background: 'none', border: 'none', color: '#2563eb', padding: 0, marginTop: '4px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' },
  badge: { borderRadius: '999px', padding: '3px 10px', fontSize: '12px', fontWeight: '800', whiteSpace: 'nowrap' },
  badgeReconstruido: { background: '#f1f5f9', color: '#64748b', border: '1px solid #e2e8f0', borderRadius: '999px', padding: '1px 8px', fontSize: '11px', fontWeight: '700' },
  pre: { margin: 0, fontSize: '12px', whiteSpace: 'pre-wrap', wordBreak: 'break-word', color: '#334155' },
  vacio: { padding: '20px', textAlign: 'center', color: '#94a3b8' },
  paginacion: { display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '12px', marginTop: '14px', fontSize: '14px', color: '#475569', flexWrap: 'wrap' },
};
