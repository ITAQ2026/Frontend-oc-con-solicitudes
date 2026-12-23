import React, { useEffect, useMemo, useState } from 'react';
import api from './api';
import { Eye, FileText, Loader2, Save, Trash2 } from 'lucide-react';
import FechaEditable from './FechaEditable';
import DetalleFactura from './DetalleFactura';

const ADMIN_DELETE_EMAIL = 'admin@sistema.com';

const formVacio = () => ({
  orden_compra_ids: [],
  proveedor: '',
  descripcion: '',
  solicitado_por: '',
  fecha: new Date().toISOString().slice(0, 10),
  numero_factura: '',
  condicion_pago: '',
  monto_total: '',
  moneda: 'PESOS',
  tipo_iva: 'FINAL',
});

const refOrden = (id) => `OC-${String(id).padStart(4, '0')}`;

// Órdenes que cubre una factura (las facturas viejas solo traen orden_compra_id)
const idsOrdenes = (factura) => {
  const ids = (factura?.ordenes_compra || []).map((o) => o.id).sort((a, b) => a - b);
  if (ids.length) return ids;
  return factura?.orden_compra_id ? [factura.orden_compra_id] : [];
};

const Facturas = ({ user }) => {
  const [ordenes, setOrdenes] = useState([]);
  const [facturas, setFacturas] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busquedaOrden, setBusquedaOrden] = useState('');
  const [form, setForm] = useState(formVacio());
  const [detalle, setDetalle] = useState(null);

  const canDelete = (user?.email || '').toLowerCase().trim() === ADMIN_DELETE_EMAIL;

  useEffect(() => {
    cargarDatos();
  }, []);

  const cargarDatos = async () => {
    try {
      const [resOrdenes, resFacturas] = await Promise.all([
        api.get('/api/ordenes-compra'),
        api.get('/api/facturas'),
      ]);
      setOrdenes((resOrdenes.data || []).filter((o) => !o.eliminada));
      setFacturas(resFacturas.data || []);
    } catch (err) {
      console.error('Error cargando facturas:', err);
      alert('No se pudieron cargar los datos de facturas.');
    }
  };

  const ordenesSeleccionadas = useMemo(() => {
    return form.orden_compra_ids
      .map((id) => ordenes.find((orden) => orden.id === id))
      .filter(Boolean);
  }, [ordenes, form.orden_compra_ids]);

  // Facturas ya cargadas por cada orden (una orden puede tener varias)
  const facturasPorOrden = useMemo(() => {
    const mapa = {};
    facturas.forEach((factura) => {
      idsOrdenes(factura).forEach((id) => {
        (mapa[id] = mapa[id] || []).push(factura.numero_factura);
      });
    });
    return mapa;
  }, [facturas]);

  const nombreProveedor = (orden) => orden?.proveedorNombre || orden?.proveedor || '';

  const describirOrden = (orden) => {
    const items = Array.isArray(orden?.items) ? orden.items : [];
    if (items.length > 0) {
      return items
        .map((item) => [item.producto, item.cantidad ? `x${item.cantidad}` : null].filter(Boolean).join(' '))
        .join(' / ');
    }
    return orden?.especificaciones || '';
  };

  const obtenerSolicitante = (orden) => {
    // Una orden puede agrupar varias solicitudes: se listan todos los solicitantes
    const solicitantes = [...new Set((orden?.solicitudes || []).map((s) => s.solicitante).filter(Boolean))];
    if (solicitantes.length) return solicitantes.join(', ');
    return orden?.solicitud?.solicitante || orden?.solicitante || orden?.autoriza || '';
  };

  // Marca o desmarca una orden y recalcula proveedor, descripción y solicitantes
  // con todas las órdenes marcadas.
  const toggleOrden = (orden) => {
    const ids = form.orden_compra_ids.includes(orden.id)
      ? form.orden_compra_ids.filter((id) => id !== orden.id)
      : [...form.orden_compra_ids, orden.id];
    const marcadas = ids.map((id) => ordenes.find((o) => o.id === id)).filter(Boolean);

    if (!marcadas.length) {
      setForm({ ...form, orden_compra_ids: [], proveedor: '', descripcion: '', solicitado_por: '' });
      return;
    }

    const varias = marcadas.length > 1;
    const solicitantes = [...new Set(
      marcadas.flatMap((o) => obtenerSolicitante(o).split(', ')).filter(Boolean)
    )];
    const primera = marcadas[0];

    setForm({
      ...form,
      orden_compra_ids: ids,
      proveedor: nombreProveedor(primera),
      descripcion: marcadas
        .map((o) => (varias ? `${refOrden(o.id)}: ${describirOrden(o)}` : describirOrden(o)))
        .join('\n'),
      solicitado_por: solicitantes.join(', '),
      condicion_pago: primera.condicionPago || primera.formaPago || form.condicion_pago,
    });
  };

  const ordenesFiltradas = useMemo(() => {
    const texto = busquedaOrden.trim().toLowerCase();
    if (!texto) return ordenes;
    return ordenes.filter((orden) =>
      [refOrden(orden.id), String(orden.id), nombreProveedor(orden), obtenerSolicitante(orden)]
        .join(' ')
        .toLowerCase()
        .includes(texto)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ordenes, busquedaOrden]);

  const proveedoresMezclados = new Set(
    ordenesSeleccionadas.map((o) => nombreProveedor(o).trim().toLowerCase())
  ).size > 1;

  const enviar = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const payload = {
        ...form,
        monto_total: Number(form.monto_total),
      };

      await api.post('/api/facturas', payload);
      alert('Factura registrada con exito.');
      setForm(formVacio());
      setBusquedaOrden('');
      cargarDatos();
    } catch (err) {
      alert('Error: ' + (err.response?.data?.message || err.message));
    } finally {
      setLoading(false);
    }
  };

  const eliminar = async (factura) => {
    if (!canDelete) return;
    const ok = window.confirm(`Borrar factura ${factura.numero_factura}?`);
    if (!ok) return;

    try {
      await api.delete(`/api/facturas/${factura.id}`);
      cargarDatos();
    } catch (err) {
      alert('Error: ' + err.message);
    }
  };

  const formatoMoneda = (factura) => {
    const simbolo = factura.moneda === 'USD' ? 'U$D' : '$';
    return `${simbolo} ${Number(factura.monto_total || 0).toLocaleString('es-AR', { minimumFractionDigits: 2 })}`;
  };

  const numeroOrden = (factura) => {
    const ids = idsOrdenes(factura);
    if (!ids.length) return 'S/D';
    return ids.map(refOrden).join(', ');
  };

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <h2 style={styles.header}><FileText size={26} /> Carga de Facturas</h2>

        <form onSubmit={enviar} style={styles.form}>
          <div style={styles.full}>
            <label style={styles.label}>Ordenes de compra</label>
            <p style={styles.ayuda}>
              Podés marcar varias órdenes del mismo proveedor si la factura las cubre a todas. Una orden puede tener varias facturas.
            </p>
            <input
              style={{ ...styles.input, marginBottom: '8px' }}
              placeholder="Buscar por número de OC, proveedor o solicitante..."
              value={busquedaOrden}
              onChange={(e) => setBusquedaOrden(e.target.value)}
            />
            <div style={styles.listaOrdenes}>
              {ordenesFiltradas.length === 0 && (
                <div style={styles.sinOrdenes}>No hay órdenes que coincidan.</div>
              )}
              {ordenesFiltradas.map((orden) => {
                const marcada = form.orden_compra_ids.includes(orden.id);
                const yaFacturada = facturasPorOrden[orden.id];
                return (
                  <label key={orden.id} style={{ ...styles.filaOrden, ...(marcada ? styles.filaOrdenMarcada : {}) }}>
                    <input type="checkbox" checked={marcada} onChange={() => toggleOrden(orden)} />
                    <strong>{refOrden(orden.id)}</strong>
                    <span>{nombreProveedor(orden)}</span>
                    <span style={{ color: '#64748b' }}>{obtenerSolicitante(orden) || 'Sin solicitante'}</span>
                    {yaFacturada && (
                      <span style={styles.badgeFacturada} title="Facturas ya cargadas para esta orden">
                        FC: {yaFacturada.join(', ')}
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
            <div style={styles.resumenOrdenes}>
              {form.orden_compra_ids.length
                ? `Seleccionadas: ${ordenesSeleccionadas.map((o) => refOrden(o.id)).join(', ')}`
                : 'Sin orden de compra'}
            </div>
            {proveedoresMezclados && (
              <div style={styles.alerta}>
                Atención: las órdenes marcadas son de proveedores distintos.
              </div>
            )}
          </div>

          <div>
            <label style={styles.label}>Proveedor</label>
            <input style={styles.input} value={form.proveedor} onChange={(e) => setForm({ ...form, proveedor: e.target.value })} required />
          </div>
          <div>
            <label style={styles.label}>Solicito</label>
            <input style={styles.input} value={form.solicitado_por} onChange={(e) => setForm({ ...form, solicitado_por: e.target.value })} />
          </div>
          <div style={styles.full}>
            <label style={styles.label}>Descripcion</label>
            <textarea style={styles.textarea} value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} />
          </div>

          <div>
            <label style={styles.label}>Fecha</label>
            <input style={styles.input} type="date" value={form.fecha} onChange={(e) => setForm({ ...form, fecha: e.target.value })} required />
          </div>
          <div>
            <label style={styles.label}>Numero de factura</label>
            <input style={styles.input} value={form.numero_factura} onChange={(e) => setForm({ ...form, numero_factura: e.target.value })} required />
          </div>
          <div>
            <label style={styles.label}>Condicion de pago</label>
            <input style={styles.input} value={form.condicion_pago} onChange={(e) => setForm({ ...form, condicion_pago: e.target.value })} required />
          </div>
          <div>
            <label style={styles.label}>Monto total</label>
            <input style={styles.input} type="number" step="0.01" min="0" value={form.monto_total} onChange={(e) => setForm({ ...form, monto_total: e.target.value })} required />
          </div>
          <div>
            <label style={styles.label}>Moneda</label>
            <select style={styles.input} value={form.moneda} onChange={(e) => setForm({ ...form, moneda: e.target.value })}>
              <option value="PESOS">Pesos</option>
              <option value="USD">Dolares</option>
            </select>
          </div>
          <div>
            <label style={styles.label}>IVA / Final</label>
            <select style={styles.input} value={form.tipo_iva} onChange={(e) => setForm({ ...form, tipo_iva: e.target.value })}>
              <option value="FINAL">Final</option>
              <option value="IVA">Tiene IVA</option>
            </select>
          </div>

          {ordenesSeleccionadas.length > 0 && (
            <div style={styles.infoBox}>
              Datos tomados de {ordenesSeleccionadas.map((o) => refOrden(o.id)).join(', ')}: proveedor, descripcion y solicitante.
            </div>
          )}

          <button type="submit" style={styles.btnSubmit} disabled={loading}>
            {loading ? <Loader2 size={18} /> : <><Save size={18} /> Guardar factura</>}
          </button>
        </form>
      </div>

      <div style={styles.card}>
        <h3 style={styles.header}>Facturas cargadas</h3>
        <div style={styles.tableWrap}>
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>Fecha</th>
                <th style={styles.th}>Proveedor</th>
                <th style={styles.th}>Solicito</th>
                <th style={styles.th}>Factura</th>
                <th style={styles.th}>Orden de compra</th>
                <th style={styles.th}>Total</th>
                <th style={{ ...styles.th, textAlign: 'right' }}>Detalle</th>
                {canDelete && <th style={{ ...styles.th, textAlign: 'right' }}>Borrar</th>}
              </tr>
            </thead>
            <tbody>
              {facturas.length === 0 ? (
                <tr><td colSpan={canDelete ? 8 : 7} style={styles.empty}>No hay facturas cargadas.</td></tr>
              ) : facturas.map((factura) => (
                <tr key={factura.id}>
                  <td style={styles.td}>
                    {/* La fecha es de calendario (sin hora): se lee en UTC para que no se corra un día */}
                    <FechaEditable
                      valor={factura.fecha}
                      soloDia
                      editable={!!user?.puede_modificar_fechas}
                      onGuardar={async (fecha) => { await api.patch(`/api/facturas/${factura.id}/fecha`, { fecha }); cargarDatos(); }}
                    />
                  </td>
                  <td style={styles.td}>{factura.proveedor}</td>
                  <td style={styles.td}>{factura.solicitado_por || 'S/D'}</td>
                  <td style={styles.td}>{factura.numero_factura}</td>
                  <td style={styles.td}>{numeroOrden(factura)}</td>
                  <td style={styles.td}>{formatoMoneda(factura)}</td>
                  <td style={{ ...styles.td, textAlign: 'right' }}>
                    <button style={styles.btnDetalle} onClick={() => setDetalle(factura)} title="Ver detalle de la factura">
                      <Eye size={16} />
                    </button>
                  </td>
                  {canDelete && (
                    <td style={{ ...styles.td, textAlign: 'right' }}>
                      <button style={styles.btnDelete} onClick={() => eliminar(factura)} title="Borrar factura">
                        <Trash2 size={16} />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {detalle && (
        <DetalleFactura
          factura={facturas.find((f) => f.id === detalle.id) || detalle}
          ordenes={ordenes}
          facturas={facturas}
          idsOrdenes={idsOrdenes}
          onCerrar={() => setDetalle(null)}
        />
      )}
    </div>
  );
};

const styles = {
  container: { padding: '20px 10px', backgroundColor: '#f1f5f9', minHeight: '100vh', boxSizing: 'border-box' },
  card: { background: 'white', borderRadius: '12px', padding: '24px', maxWidth: '1050px', margin: '0 auto 22px', boxShadow: '0 8px 18px rgba(15,23,42,0.08)' },
  header: { display: 'flex', alignItems: 'center', gap: '10px', color: '#0f172a', margin: '0 0 18px', fontSize: '22px', fontWeight: '800' },
  form: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', background: '#f8fafc', padding: '18px', borderRadius: '10px', border: '1px solid #e2e8f0' },
  full: { gridColumn: '1 / -1' },
  label: { display: 'block', fontSize: '11px', fontWeight: '800', color: '#475569', textTransform: 'uppercase', marginBottom: '6px' },
  input: { width: '100%', padding: '11px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', boxSizing: 'border-box', background: 'white' },
  textarea: { width: '100%', minHeight: '72px', padding: '11px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', boxSizing: 'border-box', resize: 'vertical' },
  ayuda: { margin: '0 0 8px', fontSize: '12px', color: '#64748b' },
  listaOrdenes: { maxHeight: '240px', overflowY: 'auto', background: 'white', borderRadius: '8px', border: '1px solid #cbd5e1' },
  filaOrden: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px', padding: '9px 12px', borderBottom: '1px solid #f1f5f9', fontSize: '13px', cursor: 'pointer' },
  filaOrdenMarcada: { background: '#e0f2fe' },
  badgeFacturada: { marginLeft: 'auto', background: '#fef3c7', color: '#92400e', borderRadius: '6px', padding: '2px 8px', fontSize: '11px', fontWeight: '700' },
  sinOrdenes: { padding: '14px', textAlign: 'center', color: '#94a3b8', fontSize: '13px' },
  resumenOrdenes: { marginTop: '8px', fontSize: '12px', fontWeight: '700', color: '#0369a1' },
  alerta: { marginTop: '8px', background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '8px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: '700' },
  infoBox: { gridColumn: '1 / -1', background: '#e0f2fe', border: '1px solid #bae6fd', color: '#075985', padding: '10px 12px', borderRadius: '8px', fontSize: '13px', fontWeight: '600' },
  btnSubmit: { gridColumn: '1 / -1', background: '#0f172a', color: 'white', border: 'none', padding: '13px', borderRadius: '8px', cursor: 'pointer', fontWeight: '800', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' },
  tableWrap: { overflowX: 'auto' },
  table: { width: '100%', borderCollapse: 'collapse', minWidth: '760px' },
  th: { textAlign: 'left', padding: '12px', borderBottom: '2px solid #e2e8f0', color: '#64748b', fontSize: '12px', textTransform: 'uppercase' },
  td: { padding: '12px', borderBottom: '1px solid #f1f5f9', fontSize: '14px', color: '#1e293b' },
  empty: { padding: '24px', textAlign: 'center', color: '#94a3b8' },
  btnDetalle: { background: '#e0f2fe', color: '#0369a1', border: 'none', borderRadius: '8px', padding: '8px', cursor: 'pointer' },
  btnDelete: { background: '#fee2e2', color: '#dc2626', border: 'none', borderRadius: '8px', padding: '8px', cursor: 'pointer' },
};

export default Facturas;
