import React, { useEffect } from 'react';
import { X, FileText } from 'lucide-react';

const refOrden = (id) => `OC-${String(id).padStart(4, '0')}`;
const refSolicitud = (id) => `SC-${String(id).padStart(4, '0')}`;
const tasaIva = (iva) => (parseFloat(String(iva ?? '').replace(',', '.')) || 0) / 100;
const dinero = (n, moneda) =>
  `${moneda === 'USD' ? 'U$D' : '$'} ${Number(n || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Solicitudes de una OC (las viejas solo traen la solicitud única)
const solicitudesDe = (oc) => {
  const lista = oc?.solicitudes?.length ? oc.solicitudes : oc?.solicitud ? [oc.solicitud] : [];
  const vistas = new Set();
  return lista.filter((s) => s && !vistas.has(s.id) && vistas.add(s.id));
};

// Totales de una OC por moneda (sin IVA y con IVA)
const totalesOrden = (oc) => {
  const porMoneda = {};
  (oc?.items || []).forEach((i) => {
    const moneda = i.moneda || 'PESOS';
    const neto = Number(i.cantidad || 0) * Number(i.precio || 0);
    const t = (porMoneda[moneda] = porMoneda[moneda] || { neto: 0, total: 0 });
    t.neto += neto;
    t.total += neto * (1 + tasaIva(i.iva));
  });
  return porMoneda;
};

// Detalle de una factura cargada, con las órdenes de compra que cubre
const DetalleFactura = ({ factura, ordenes, facturas, idsOrdenes, onCerrar }) => {
  useEffect(() => {
    const alTeclear = (e) => e.key === 'Escape' && onCerrar();
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [onCerrar]);

  const ids = idsOrdenes(factura);
  const ocs = ids.map((id) => ({ id, oc: ordenes.find((o) => o.id === id) }));

  // Suma de las OC con IVA, por moneda
  const sumaOrdenes = {};
  ocs.forEach(({ oc }) => {
    Object.entries(totalesOrden(oc)).forEach(([moneda, t]) => {
      sumaOrdenes[moneda] = (sumaOrdenes[moneda] || 0) + t.total;
    });
  });
  const monedasOc = Object.keys(sumaOrdenes);
  const comparable = ocs.every(({ oc }) => oc) && monedasOc.length === 1 && monedasOc[0] === (factura.moneda || 'PESOS');
  const diferencia = comparable ? Number(factura.monto_total || 0) - sumaOrdenes[monedasOc[0]] : null;

  // Otras facturas cargadas para las mismas órdenes
  const otras = facturas.filter((f) => f.id !== factura.id && idsOrdenes(f).some((id) => ids.includes(id)));

  const fechaFactura = factura.fecha ? new Date(factura.fecha).toLocaleDateString('es-AR', { timeZone: 'UTC' }) : 'S/D';
  const fechaCarga = factura.fecha_registro ? new Date(factura.fecha_registro).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }) : 'S/D';

  const datos = [
    ['Fecha de la factura', fechaFactura],
    ['Cargada el', fechaCarga],
    ['Proveedor', factura.proveedor],
    ['Solicitó', factura.solicitado_por || 'S/D'],
    ['Condición de pago', factura.condicion_pago || 'S/D'],
    ['Moneda', factura.moneda === 'USD' ? 'Dólares' : 'Pesos'],
    ['IVA / Final', factura.tipo_iva === 'IVA' ? 'Tiene IVA' : 'Final'],
    ['Monto total', dinero(factura.monto_total, factura.moneda)],
  ];

  return (
    <div style={styles.fondo} onClick={onCerrar}>
      <div style={styles.modal} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div style={styles.cabecera}>
          <h3 style={styles.titulo}><FileText size={22} /> Factura {factura.numero_factura}</h3>
          <button type="button" onClick={onCerrar} style={styles.cerrar} title="Cerrar"><X size={20} /></button>
        </div>

        <div style={styles.grilla}>
          {datos.map(([etiqueta, valor]) => (
            <div key={etiqueta} style={styles.dato}>
              <div style={styles.etiqueta}>{etiqueta}</div>
              <div style={styles.valor}>{valor}</div>
            </div>
          ))}
        </div>
        {factura.descripcion && (
          <div style={styles.descripcion}>
            <div style={styles.etiqueta}>Descripción</div>
            {factura.descripcion}
          </div>
        )}

        <h4 style={styles.subtitulo}>Órdenes de compra ({ids.length || 'ninguna'})</h4>
        {ocs.map(({ id, oc }) => {
          if (!oc) {
            return <div key={id} style={styles.ocNoDisponible}>{refOrden(id)}: no está disponible en el listado de órdenes.</div>;
          }
          const totales = totalesOrden(oc);
          const scs = solicitudesDe(oc);
          return (
            <div key={id} style={styles.oc}>
              <div style={styles.ocCabecera}>
                <strong>{refOrden(id)}</strong>
                <span>{oc.proveedorNombre || oc.proveedor}</span>
                <span style={styles.gris}>{new Date(oc.fecha).toLocaleDateString('es-AR')}</span>
                <span style={styles.gris}>Generó: {oc.creado_por_nombre || 'S/D'}</span>
                {oc.autoriza && <span style={styles.gris}>Autoriza: {oc.autoriza}</span>}
                {(oc.formaPago || oc.condicionPago) && <span style={styles.gris}>Pago: {[oc.formaPago, oc.condicionPago].filter(Boolean).join(' · ')}</span>}
              </div>
              <div style={styles.solicitudes}>
                {scs.length
                  ? scs.map((s) => <span key={s.id} style={styles.chip}>{refSolicitud(s.id)} · {s.solicitante}{s.area ? ` (${s.area})` : ''}</span>)
                  : <span style={styles.gris}>Compra directa, sin solicitud</span>}
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={styles.tabla}>
                  <thead>
                    <tr>
                      <th style={styles.th}>Producto</th>
                      <th style={{ ...styles.th, textAlign: 'right' }}>Cant.</th>
                      <th style={{ ...styles.th, textAlign: 'right' }}>Precio unit.</th>
                      <th style={{ ...styles.th, textAlign: 'right' }}>IVA</th>
                      <th style={{ ...styles.th, textAlign: 'right' }}>Subtotal</th>
                      <th style={{ ...styles.th, textAlign: 'right' }}>Con IVA</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(oc.items || []).map((i) => {
                      const neto = Number(i.cantidad || 0) * Number(i.precio || 0);
                      return (
                        <tr key={i.id}>
                          <td style={styles.td}>{i.producto}</td>
                          <td style={{ ...styles.td, textAlign: 'right' }}>{i.cantidad}</td>
                          <td style={{ ...styles.td, textAlign: 'right' }}>{dinero(i.precio, i.moneda)}</td>
                          <td style={{ ...styles.td, textAlign: 'right' }}>{i.iva || '-'}</td>
                          <td style={{ ...styles.td, textAlign: 'right' }}>{dinero(neto, i.moneda)}</td>
                          <td style={{ ...styles.td, textAlign: 'right' }}>{dinero(neto * (1 + tasaIva(i.iva)), i.moneda)}</td>
                        </tr>
                      );
                    })}
                    {Object.entries(totales).map(([moneda, t]) => (
                      <tr key={moneda}>
                        <td colSpan={4} style={{ ...styles.td, textAlign: 'right', fontWeight: 800 }}>Total {refOrden(id)}</td>
                        <td style={{ ...styles.td, textAlign: 'right', fontWeight: 800 }}>{dinero(t.neto, moneda)}</td>
                        <td style={{ ...styles.td, textAlign: 'right', fontWeight: 800 }}>{dinero(t.total, moneda)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}

        {ids.length > 0 && (
          <div style={styles.resumen}>
            <div>Total de las órdenes con IVA: <strong>{monedasOc.map((m) => dinero(sumaOrdenes[m], m)).join(' + ') || '-'}</strong></div>
            <div>Monto de la factura: <strong>{dinero(factura.monto_total, factura.moneda)}</strong></div>
            {diferencia !== null && (
              <div style={{ color: Math.abs(diferencia) < 1 ? '#15803d' : '#b45309', fontWeight: 700 }}>
                {Math.abs(diferencia) < 1
                  ? 'La factura coincide con el total de las órdenes.'
                  : `Diferencia: ${dinero(diferencia, factura.moneda)} (${diferencia > 0 ? 'la factura es mayor' : 'la factura es menor'}; puede haber otras facturas o ajustes).`}
              </div>
            )}
          </div>
        )}

        {otras.length > 0 && (
          <div style={styles.otras}>
            Otras facturas de estas órdenes:{' '}
            {otras.map((f) => `${f.numero_factura} (${dinero(f.monto_total, f.moneda)})`).join(', ')}
          </div>
        )}
      </div>
    </div>
  );
};

const styles = {
  fondo: { position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '30px 12px', overflowY: 'auto', zIndex: 1000 },
  modal: { background: 'white', borderRadius: '12px', padding: '22px', width: '100%', maxWidth: '900px', boxShadow: '0 20px 40px rgba(15,23,42,0.3)', boxSizing: 'border-box' },
  cabecera: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '14px' },
  titulo: { display: 'flex', alignItems: 'center', gap: '8px', margin: 0, color: '#0f172a', fontSize: '20px', fontWeight: 800 },
  cerrar: { background: '#f1f5f9', border: 'none', borderRadius: '8px', padding: '6px', cursor: 'pointer', display: 'inline-flex' },
  grilla: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px', marginBottom: '12px' },
  dato: { background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '8px 10px' },
  etiqueta: { fontSize: '11px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', marginBottom: '3px' },
  valor: { fontSize: '14px', color: '#0f172a', fontWeight: 600 },
  descripcion: { background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '8px 10px', fontSize: '14px', whiteSpace: 'pre-wrap', color: '#334155', marginBottom: '12px' },
  subtitulo: { margin: '16px 0 8px', fontSize: '16px', color: '#0f172a', fontWeight: 800 },
  oc: { border: '1px solid #e2e8f0', borderRadius: '10px', padding: '12px', marginBottom: '12px' },
  ocCabecera: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px', fontSize: '14px', marginBottom: '6px' },
  ocNoDisponible: { border: '1px dashed #cbd5e1', borderRadius: '10px', padding: '10px', marginBottom: '12px', color: '#64748b', fontSize: '13px' },
  gris: { color: '#64748b', fontSize: '13px' },
  solicitudes: { display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '8px' },
  chip: { background: '#e0f2fe', color: '#0369a1', borderRadius: '6px', padding: '2px 8px', fontSize: '12px', fontWeight: 700 },
  tabla: { width: '100%', borderCollapse: 'collapse', minWidth: '600px' },
  th: { textAlign: 'left', padding: '6px 8px', borderBottom: '2px solid #e2e8f0', color: '#64748b', fontSize: '11px', textTransform: 'uppercase' },
  td: { padding: '6px 8px', borderBottom: '1px solid #f1f5f9', fontSize: '13px', color: '#1e293b' },
  resumen: { background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '10px 12px', fontSize: '14px', display: 'grid', gap: '4px' },
  otras: { marginTop: '10px', fontSize: '13px', color: '#92400e', background: '#fef3c7', borderRadius: '8px', padding: '8px 12px' },
};

export default DetalleFactura;
