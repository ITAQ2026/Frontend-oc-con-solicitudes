import React from 'react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Paperclip, Pencil, Trash2, Award, History, Star, CheckCircle } from 'lucide-react';
import api from './api';

// Componente compartido por Comparativos (comprador) y Aprobaciones
// (Coordinador / Directorio): cuadro de ítems x presupuestos, resumen y
// historial de decisiones. El comprador sugiere un presupuesto y el
// aprobador elige cuál aprueba.

export const refCC = (id) => `CC-${String(id).padStart(4, '0')}`;

export const pesos = (n) =>
  n == null ? '-' : `$ ${Number(n).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const enMoneda = (n, moneda) =>
  n == null
    ? '-'
    : `${moneda === 'USD' ? 'U$D' : '$'} ${Number(n).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const NOMBRE_INSTANCIA = {
  NINGUNA: 'No requiere aprobación (hasta $200.000)',
  COORDINADOR: 'Coordinador de compras',
  DIRECTORIO: 'Directorio',
};

export const NOMBRE_DECISION = { APROBAR: 'Aprobó', RECHAZAR: 'Rechazó', OBSERVAR: 'Observó' };

export const colorEstado = (estado) => {
  const colores = {
    BORRADOR: ['#f1f5f9', '#475569'],
    'PENDIENTE COORDINADOR': ['#fef3c7', '#92400e'],
    'PENDIENTE DIRECTORIO': ['#fef3c7', '#92400e'],
    'FACTIBILIDAD DIRECTORIO': ['#fef3c7', '#92400e'],
    OBSERVADO: ['#ffedd5', '#9a3412'],
    APROBADO: ['#dcfce7', '#166534'],
    Aprobado: ['#dcfce7', '#166534'],
    RECHAZADO: ['#fee2e2', '#991b1b'],
    Rechazado: ['#fee2e2', '#991b1b'],
    'OC EMITIDA': ['#e0f2fe', '#0369a1'],
  };
  const [background, color] = colores[estado] || ['#f1f5f9', '#475569'];
  return { background, color, padding: '4px 10px', borderRadius: '12px', fontSize: '11px', fontWeight: '800', whiteSpace: 'nowrap' };
};

// Abre el archivo adjunto de un presupuesto en otra pestaña
export const verAdjunto = async (comparativoId, presupuesto) => {
  try {
    const res = await api.get(`/api/comparativos/${comparativoId}/presupuestos/${presupuesto.id}/adjunto`);
    const blob = await (await fetch(res.data.adjunto)).blob();
    window.open(URL.createObjectURL(blob), '_blank');
  } catch (err) {
    alert('No se pudo abrir el adjunto: ' + (err.response?.data?.message || err.message));
  }
};

// Presupuestos que cotizaron algo (los que se pueden aprobar)
export const presupuestosValidos = (c) =>
  (c.presupuestos || []).filter((p) => (p.precios || []).length > 0);

// Votos de aprobación de la ronda actual, por presupuesto
const votosPorPresupuesto = (c) => {
  const votos = {};
  (c.historial || [])
    .filter((h) => h.tipo === 'COMPARATIVO' && h.ronda === c.ronda && h.decision === 'APROBAR' && h.presupuesto_id)
    .forEach((h) => { (votos[h.presupuesto_id] = votos[h.presupuesto_id] || []).push(h.usuario_nombre.split(' ')[0]); });
  return votos;
};

export const HistorialDecisiones = ({ historial, presupuestos = [] }) => {
  if (!historial?.length) return null;
  const proveedor = (id) => presupuestos.find((p) => p.id === id)?.proveedor;
  return (
    <div style={styles.historial}>
      <h4 style={styles.subtitulo}><History size={14} /> Historial de decisiones</h4>
      {historial.map((h) => (
        <div key={h.id} style={styles.filaHistorial}>
          <span style={{ ...styles.decision, ...(h.decision === 'APROBAR' ? styles.decAprobar : h.decision === 'RECHAZAR' ? styles.decRechazar : styles.decObservar) }}>
            {NOMBRE_DECISION[h.decision] || h.decision}{h.presupuesto_id && proveedor(h.presupuesto_id) ? ` ${proveedor(h.presupuesto_id)}` : ''}
          </span>
          <strong>{h.usuario_nombre}</strong>
          <span style={{ color: '#64748b' }}>
            {h.instancia === 'DIRECTORIO' ? 'Directorio' : 'Coordinador'} · ronda {h.ronda} · {new Date(h.fecha).toLocaleString('es-AR')}
          </span>
          {h.comentario && <div style={styles.comentario}>{h.comentario}</div>}
        </div>
      ))}
    </div>
  );
};

/**
 * modo:
 *  - "comprador": puede sugerir, editar y borrar presupuestos (onSugerir, onEditarPresupuesto, onEliminarPresupuesto)
 *  - "aprobador": elige qué presupuesto aprueba (seleccion, onSeleccionar)
 *  - "lectura": solo muestra
 */
const CuadroComparativo = ({ comparativo: c, modo = 'lectura', onSugerir, onEditarPresupuesto, onEliminarPresupuesto, seleccion, onSeleccionar }) => {
  const calc = c.calculo;
  const presupuestos = c.presupuestos || [];
  const votos = votosPorPresupuesto(c);
  const calcItem = (itemId) => calc.items.find((i) => i.id === itemId) || { ofertas: {} };
  const minimo = calc.minimo_presupuestos ?? calc.tramo.minimoPresupuestos;
  const minimoOk = calc.presupuestos_validos >= minimo;
  // Urgente con menos presupuestos que el mínimo normal del tramo
  const excepcion = c.es_urgente && calc.presupuestos_validos < calc.tramo.minimoPresupuestos;
  const sugerido = presupuestos.find((p) => p.id === c.presupuesto_sugerido_id);
  const aprobado = presupuestos.find((p) => p.id === c.presupuesto_aprobado_id);

  const resaltado = (p) =>
    (modo === 'aprobador' && seleccion === p.id) || (modo !== 'aprobador' && c.presupuesto_aprobado_id === p.id);

  return (
    <div>
      <div style={styles.tablaWrap}>
        <table style={styles.tabla}>
          <thead>
            <tr>
              <th style={{ ...styles.th, minWidth: '220px' }}>Ítem</th>
              <th style={styles.th}>Cant.</th>
              {presupuestos.map((p) => {
                const cotiza = (p.precios || []).length > 0;
                return (
                  <th key={p.id} style={{ ...styles.th, minWidth: '180px', ...(resaltado(p) ? styles.colResaltada : {}) }}>
                    {modo === 'aprobador' && cotiza && !calc.por_item && (
                      <label style={styles.elegir}>
                        <input type="radio" name={`elegir-${c.id}`} checked={seleccion === p.id} onChange={() => onSeleccionar(p.id)} />
                        Aprobar este
                      </label>
                    )}
                    <div style={{ fontWeight: '800', color: '#0f172a' }}>{p.proveedor}</div>
                    <div style={styles.marcas}>
                      {c.presupuesto_aprobado_id === p.id && <span style={styles.marcaAprobado}><CheckCircle size={11} /> Aprobado</span>}
                      {c.presupuesto_sugerido_id === p.id && <span style={styles.marcaSugerido}><Star size={11} /> Sugerido</span>}
                      {calc.mas_barato_id === p.id && <span style={styles.marcaBarato}>Más barato</span>}
                      {votos[p.id] && <span style={styles.marcaVotos}>Votos: {votos[p.id].join(', ')}</span>}
                    </div>
                    <div style={styles.cabeceraDato}>{p.moneda === 'USD' ? 'Dólares' : 'Pesos'}{p.condicion_pago ? ` · ${p.condicion_pago}` : ''}</div>
                    {p.plazo_entrega && <div style={styles.cabeceraDato}>Entrega: {p.plazo_entrega}</div>}
                    {p.validez && <div style={styles.cabeceraDato}>Validez: {p.validez}</div>}
                    {p.observaciones && <div style={{ ...styles.cabeceraDato, fontStyle: 'italic' }}>{p.observaciones}</div>}
                    <div style={styles.accionesCabecera}>
                      {p.adjunto_nombre && (
                        <button type="button" style={styles.btnMini} onClick={() => verAdjunto(c.id, p)} title={p.adjunto_nombre}>
                          <Paperclip size={13} /> Ver
                        </button>
                      )}
                      {modo === 'comprador' && (
                        <>
                          {cotiza && (
                            <button
                              type="button"
                              style={{ ...styles.btnMini, ...(c.presupuesto_sugerido_id === p.id ? styles.btnMiniActivo : {}) }}
                              onClick={() => onSugerir(c.presupuesto_sugerido_id === p.id ? null : p.id)}
                              title="Marcar como presupuesto sugerido para los aprobadores"
                            >
                              <Star size={13} /> {c.presupuesto_sugerido_id === p.id ? 'Quitar' : 'Sugerir'}
                            </button>
                          )}
                          <button type="button" style={styles.btnMini} onClick={() => onEditarPresupuesto(p)} title="Editar presupuesto"><Pencil size={13} /></button>
                          <button type="button" style={{ ...styles.btnMini, color: '#dc2626' }} onClick={() => onEliminarPresupuesto(p)} title="Borrar presupuesto"><Trash2 size={13} /></button>
                        </>
                      )}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {c.items.map((item) => {
              const ci = calcItem(item.id);
              return (
                <tr key={item.id}>
                  <td style={styles.td}>
                    <div style={{ fontWeight: '600' }}>{item.producto}</div>
                    {item.solicitud_id && <span style={styles.badgeSc}>SC-{item.solicitud_id}</span>}
                  </td>
                  <td style={styles.td}>{item.cantidad}</td>
                  {presupuestos.map((p) => {
                    const oferta = ci.ofertas[p.id];
                    const mejor = ci.mejor_presupuesto_id === p.id;
                    // Prioritaria: proveedor al que se emitió este ítem
                    const emitido = calc.por_item && item.presupuesto_adjudicado_id === p.id && (c.items_emitidos || []).includes(item.id);
                    return (
                      <td key={p.id} style={{ ...styles.td, ...(mejor ? styles.celdaMejor : {}), ...(resaltado(p) ? styles.colResaltada : {}) }}>
                        {oferta ? (
                          <>
                            <strong>{enMoneda(oferta.subtotal, p.moneda)}</strong>
                            <div style={styles.detalleCelda}>{enMoneda(oferta.precio_unitario, p.moneda)} c/u + IVA {oferta.iva}</div>
                            {p.moneda === 'USD' && <div style={styles.detalleCelda}>≈ {pesos(oferta.subtotal_pesos)}</div>}
                            {mejor && <div style={styles.textoMejor}>Mejor precio del ítem</div>}
                            {emitido && <span style={{ ...styles.marcaAprobado, marginTop: '4px' }}><CheckCircle size={11} /> Emitido</span>}
                          </>
                        ) : (
                          <span style={{ color: '#cbd5e1' }}>No cotiza</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td style={{ ...styles.td, fontWeight: '800' }} colSpan={2}>Total (con IVA)</td>
              {presupuestos.map((p) => {
                const t = calc.totales_presupuestos[p.id];
                return (
                  <td key={p.id} style={{ ...styles.td, fontWeight: '800', ...(resaltado(p) ? styles.colResaltada : {}) }}>
                    <div style={{ fontSize: '15px' }}>{enMoneda(t?.total, p.moneda)}</div>
                    {p.moneda === 'USD' && <div style={styles.detalleCelda}>≈ {pesos(t?.total_pesos)}</div>}
                    <div style={{ ...styles.detalleCelda, color: t?.completo ? '#64748b' : '#b45309' }}>
                      {t?.completo ? 'Cotiza todos los ítems' : `Cotiza ${t?.items_cotizados || 0} de ${c.items.length} ítems`}
                    </div>
                  </td>
                );
              })}
            </tr>
          </tfoot>
        </table>
        {!presupuestos.length && <div style={styles.vacio}>Todavía no hay presupuestos cargados.</div>}
      </div>

      <div style={styles.resumen}>
        <div style={styles.datoResumen}>
          <span style={styles.etiqueta}>Aprueba</span>
          <span style={styles.valor}>{NOMBRE_INSTANCIA[c.instancia || calc.tramo.instancia]}{c.es_programada ? ' · compra programada' : ''}</span>
          <span style={styles.notaResumen}>
            {calc.por_item
              ? `Prioritaria: suma del precio más alto de cada ítem: ${pesos(c.monto_maximo ?? calc.monto_maximo)}`
              : `Según el presupuesto más caro: ${pesos(c.monto_maximo ?? calc.monto_maximo)}`}
          </span>
        </div>
        {calc.por_item && (
          <div style={{ ...styles.datoResumen, borderColor: '#fdba74', background: '#fff7ed' }}>
            <span style={styles.etiqueta}>Compra prioritaria</span>
            <span style={styles.valor}>Se aprueba una vez · órdenes por ítem</span>
            {['APROBADO', 'OC EMITIDA'].includes(c.estado) && (
              <span style={styles.notaResumen}>
                Emitido: {(c.items_emitidos || []).length} de {c.items.length} ítems · {pesos(c.total_adjudicado || 0)}
              </span>
            )}
          </div>
        )}
        <div style={styles.datoResumen}>
          <span style={styles.etiqueta}>Presupuestos</span>
          <span style={{ ...styles.valor, color: minimoOk ? '#166534' : '#b91c1c' }}>
            {calc.presupuestos_validos} cargados · mínimo {minimo}
          </span>
          {c.es_urgente && <span style={styles.notaResumen}>Compra urgente (mínimo normal: {calc.tramo.minimoPresupuestos})</span>}
        </div>
        {sugerido && (
          <div style={styles.datoResumen}>
            <span style={styles.etiqueta}>Sugerido por el comprador</span>
            <span style={styles.valor}>{sugerido.proveedor} · {pesos(calc.totales_presupuestos[sugerido.id]?.total_pesos)}</span>
          </div>
        )}
        {aprobado && (
          <div style={{ ...styles.datoResumen, borderColor: '#86efac', background: '#f0fdf4' }}>
            <span style={styles.etiqueta}><Award size={11} /> Presupuesto aprobado</span>
            <span style={styles.valorGrande}>{aprobado.proveedor} · {pesos(c.total_adjudicado ?? calc.total_adjudicado)}</span>
          </div>
        )}
        {c.cotizacion_usd && (
          <div style={styles.datoResumen}>
            <span style={styles.etiqueta}>Cotización dólar</span>
            <span style={styles.valor}>{pesos(c.cotizacion_usd)}</span>
          </div>
        )}
      </div>

      {excepcion && modo !== 'comprador' && (
        <div style={styles.urgente}>
          <strong>COMPRA URGENTE:</strong> se envió con {calc.presupuestos_validos} presupuesto{calc.presupuestos_validos === 1 ? '' : 's'} en lugar de {calc.tramo.minimoPresupuestos}.
          {c.motivo_urgencia && <div style={{ marginTop: '4px' }}><strong>Motivo:</strong> {c.motivo_urgencia}</div>}
        </div>
      )}

      {c.motivo_adjudicacion && modo !== 'comprador' && (
        <div style={styles.motivo}><strong>Comentario del comprador:</strong> {c.motivo_adjudicacion}</div>
      )}
    </div>
  );
};

// PDF del cuadro comparativo (A4 apaisado)
export const exportarCuadroPDF = (c) => {
  const doc = new jsPDF({ orientation: 'landscape' });
  const calc = c.calculo;
  const presupuestos = c.presupuestos || [];
  const votos = votosPorPresupuesto(c);

  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text(`CUADRO COMPARATIVO ${refCC(c.id)}`, 14, 15);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  const solicitudes = (c.solicitudes || []).map((s) => `SC-${s.id} (${s.solicitante} - ${s.area})`).join(', ');
  const lineas = [
    `Estado: ${c.estado}${c.es_programada ? ' · Compra programada' : ''}   ·   Armado por: ${c.creado_por_nombre || ''}   ·   Fecha: ${new Date(c.fecha_creacion).toLocaleDateString('es-AR')}`,
    `Solicitudes: ${solicitudes}`,
    c.cotizacion_usd ? `Cotización dólar: ${pesos(c.cotizacion_usd)}` : '',
    c.es_urgente && calc.presupuestos_validos < calc.tramo.minimoPresupuestos
      ? `COMPRA URGENTE: ${calc.presupuestos_validos} presupuesto(s) en lugar de ${calc.tramo.minimoPresupuestos}. Motivo: ${c.motivo_urgencia || ''}`
      : '',
  ].filter(Boolean);
  doc.text(doc.splitTextToSize(lineas.join('\n'), 270), 14, 22);

  const calcItem = (id) => calc.items.find((i) => i.id === id) || { ofertas: {} };
  const marcas = (p) => [
    c.presupuesto_aprobado_id === p.id ? 'APROBADO' : '',
    c.presupuesto_sugerido_id === p.id ? 'Sugerido' : '',
    calc.mas_barato_id === p.id ? 'Más barato' : '',
  ].filter(Boolean).join(' · ');
  const cuerpo = c.items.map((item) => {
    const ci = calcItem(item.id);
    return [
      `${item.producto}${item.solicitud_id ? ` (SC-${item.solicitud_id})` : ''}`,
      item.cantidad,
      ...presupuestos.map((p) => {
        const o = ci.ofertas[p.id];
        if (!o) return 'No cotiza';
        return `${enMoneda(o.subtotal, p.moneda)}\n${enMoneda(o.precio_unitario, p.moneda)} c/u + IVA ${o.iva}${ci.mejor_presupuesto_id === p.id ? '\n(mejor precio)' : ''}`;
      }),
    ];
  });
  const pie = [
    'Total (con IVA)', '',
    ...presupuestos.map((p) => {
      const t = calc.totales_presupuestos[p.id];
      return `${enMoneda(t?.total, p.moneda)}${p.moneda === 'USD' ? `\n≈ ${pesos(t?.total_pesos)}` : ''}${t?.completo ? '' : `\n${t?.items_cotizados || 0} de ${c.items.length} ítems`}`;
    }),
  ];

  autoTable(doc, {
    startY: 22 + lineas.length * 5 + 4,
    head: [['Ítem', 'Cant.', ...presupuestos.map((p) => [
      p.proveedor,
      `${p.moneda === 'USD' ? 'USD' : 'Pesos'}${p.condicion_pago ? ` · ${p.condicion_pago}` : ''}`,
      p.plazo_entrega ? `Entrega: ${p.plazo_entrega}` : '',
      marcas(p),
      votos[p.id] ? `Votos: ${votos[p.id].join(', ')}` : '',
    ].filter(Boolean).join('\n'))]],
    body: cuerpo,
    foot: [pie],
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [15, 23, 42] },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
  });

  let y = doc.lastAutoTable.finalY + 8;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  const aprobado = presupuestos.find((p) => p.id === c.presupuesto_aprobado_id);
  doc.text(
    `Aprueba: ${NOMBRE_INSTANCIA[c.instancia || calc.tramo.instancia]}   ·   Presupuestos: ${calc.presupuestos_validos} (mínimo ${calc.minimo_presupuestos ?? calc.tramo.minimoPresupuestos})${aprobado ? `   ·   Aprobado: ${aprobado.proveedor} ${pesos(c.total_adjudicado ?? calc.total_adjudicado)}` : ''}`,
    14, y,
  );
  doc.setFont('helvetica', 'normal');
  y += 6;
  if (c.motivo_adjudicacion) {
    const motivo = doc.splitTextToSize(`Comentario del comprador: ${c.motivo_adjudicacion}`, 270);
    doc.text(motivo, 14, y);
    y += motivo.length * 5 + 2;
  }
  if (c.historial?.length) {
    const proveedor = (id) => presupuestos.find((p) => p.id === id)?.proveedor || '';
    autoTable(doc, {
      startY: y,
      head: [['Decisión', 'Presupuesto', 'Usuario', 'Instancia', 'Ronda', 'Fecha', 'Comentario']],
      body: c.historial.map((h) => [NOMBRE_DECISION[h.decision] || h.decision, h.presupuesto_id ? proveedor(h.presupuesto_id) : '', h.usuario_nombre, h.instancia === 'DIRECTORIO' ? 'Directorio' : 'Coordinador', h.ronda, new Date(h.fecha).toLocaleString('es-AR'), h.comentario || '']),
      theme: 'striped',
      styles: { fontSize: 8 },
      headStyles: { fillColor: [71, 85, 105] },
    });
  }
  doc.save(`${refCC(c.id)}.pdf`);
};

const styles = {
  tablaWrap: { overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '10px' },
  tabla: { width: '100%', borderCollapse: 'collapse', fontSize: '13px' },
  th: { textAlign: 'left', verticalAlign: 'top', padding: '10px', background: '#f8fafc', borderBottom: '2px solid #e2e8f0', color: '#475569', fontSize: '12px' },
  td: { padding: '10px', borderBottom: '1px solid #f1f5f9', verticalAlign: 'top' },
  colResaltada: { background: '#eff6ff', boxShadow: 'inset 2px 0 0 #2563eb, inset -2px 0 0 #2563eb' },
  elegir: { display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px', fontSize: '12px', fontWeight: '800', color: '#1d4ed8', cursor: 'pointer' },
  marcas: { display: 'flex', flexWrap: 'wrap', gap: '4px', margin: '4px 0' },
  marcaAprobado: { display: 'inline-flex', alignItems: 'center', gap: '3px', background: '#dcfce7', color: '#166534', borderRadius: '6px', padding: '1px 6px', fontSize: '10px', fontWeight: '800' },
  marcaSugerido: { display: 'inline-flex', alignItems: 'center', gap: '3px', background: '#fef3c7', color: '#92400e', borderRadius: '6px', padding: '1px 6px', fontSize: '10px', fontWeight: '800' },
  marcaBarato: { background: '#f0fdf4', color: '#166534', border: '1px solid #bbf7d0', borderRadius: '6px', padding: '0 6px', fontSize: '10px', fontWeight: '800' },
  marcaVotos: { background: '#e0e7ff', color: '#3730a3', borderRadius: '6px', padding: '1px 6px', fontSize: '10px', fontWeight: '800' },
  cabeceraDato: { fontSize: '11px', color: '#64748b', fontWeight: '500', marginTop: '2px' },
  accionesCabecera: { display: 'flex', gap: '4px', marginTop: '6px', flexWrap: 'wrap' },
  btnMini: { display: 'inline-flex', alignItems: 'center', gap: '3px', border: '1px solid #cbd5e1', background: 'white', borderRadius: '6px', padding: '3px 6px', fontSize: '11px', cursor: 'pointer', color: '#334155' },
  btnMiniActivo: { background: '#fef3c7', borderColor: '#f59e0b', color: '#92400e' },
  celdaMejor: { background: '#f0fdf4' },
  detalleCelda: { fontSize: '11px', color: '#64748b' },
  textoMejor: { fontSize: '10px', color: '#166534', fontWeight: '800', marginTop: '2px' },
  badgeSc: { display: 'inline-block', marginTop: '3px', background: '#e0f2fe', color: '#0369a1', borderRadius: '6px', padding: '1px 6px', fontSize: '10px', fontWeight: '800' },
  vacio: { padding: '20px', textAlign: 'center', color: '#94a3b8' },
  resumen: { display: 'flex', flexWrap: 'wrap', gap: '12px', marginTop: '14px' },
  datoResumen: { display: 'flex', flexDirection: 'column', gap: '2px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px 14px', minWidth: '180px' },
  etiqueta: { display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' },
  valor: { fontSize: '13px', fontWeight: '700', color: '#0f172a' },
  valorGrande: { fontSize: '16px', fontWeight: '800', color: '#166534' },
  notaResumen: { fontSize: '11px', color: '#64748b' },
  motivo: { marginTop: '12px', background: '#f8fafc', borderLeft: '4px solid #0369a1', padding: '10px 12px', fontSize: '13px', borderRadius: '6px' },
  urgente: { marginTop: '12px', padding: '10px 14px', borderRadius: '8px', background: '#fef2f2', border: '1px solid #fca5a5', color: '#991b1b', fontSize: '13px' },
  historial: { marginTop: '18px' },
  subtitulo: { display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#475569', textTransform: 'uppercase', margin: '0 0 8px' },
  filaHistorial: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', padding: '8px 0', borderBottom: '1px solid #f1f5f9', fontSize: '13px' },
  decision: { borderRadius: '6px', padding: '2px 8px', fontSize: '11px', fontWeight: '800' },
  decAprobar: { background: '#dcfce7', color: '#166534' },
  decRechazar: { background: '#fee2e2', color: '#991b1b' },
  decObservar: { background: '#ffedd5', color: '#9a3412' },
  comentario: { width: '100%', color: '#334155', background: '#f8fafc', borderRadius: '6px', padding: '6px 10px' },
};

export default CuadroComparativo;
