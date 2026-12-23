import React, { useState, useEffect } from 'react';
import api from './api';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import FechaEditable from './FechaEditable';
import { Package, Trash2, Plus, Save, Download, ClipboardList, Truck, CreditCard, History, EyeOff, RotateCcw } from 'lucide-react';

const OrdenesCompra = ({ user }) => {


  const [proveedores, setProveedores] = useState([]);
  const [solicitudesAprobadas, setSolicitudesAprobadas] = useState([]);
  const [historial, setHistorial] = useState([]);
  const [facturasPorOrden, setFacturasPorOrden] = useState({});
  const [items, setItems] = useState([{ producto: '', cantidad: 1, precio: '', moneda: 'PESOS', iva: '21%' }]);
  
  const [form, setForm] = useState({
    proveedorNombre: '',
    plazoPago: '',
    formaPago: 'TRANSFERENCIA',
    direccionDescarga: 'Av Brigadier Gral San Martin 235 - 5900 Villa María - Cba.',
    tiempoEstimado: '',
    especificaciones: '',
    autoriza: 'LUCRECIA CAPÓ LLORENTE',
    retira: '',
    solicitudIds: [],
    // Solicitudes que se dan por completas aunque les queden ítems sin comprar
    solicitudesCompletas: []
  });

  const isAdminPrincipal = (user?.email || '').toLowerCase().trim() === 'admin@sistema.com';

  useEffect(() => {
    cargarDatos();
  }, []);

  const cargarDatos = async () => {
    try {
      const [resProv, resSol, resHistorial] = await Promise.all([
        api.get('/api/proveedores'),
        // Aprobadas y con compra parcial, con lo que falta comprar de cada ítem
        api.get('/api/ordenes-compra/solicitudes-pendientes'),
        api.get('/api/ordenes-compra')
      ]);
      setProveedores(resProv.data || []);
      setSolicitudesAprobadas(resSol.data || []);
      
      setHistorial(resHistorial.data?.sort((a, b) => b.id - a.id) || []);
    } catch (err) {
      console.error("Error cargando datos:", err);
    }

    // Facturas de cada orden (una orden puede tener varias y una factura cubrir varias órdenes)
    try {
      const resFacturas = await api.get('/api/facturas');
      const mapa = {};
      (resFacturas.data || []).forEach(f => {
        const ids = f.ordenes_compra?.length ? f.ordenes_compra.map(o => o.id) : (f.orden_compra_id ? [f.orden_compra_id] : []);
        ids.forEach(id => { (mapa[id] = mapa[id] || []).push(f.numero_factura); });
      });
      setFacturasPorOrden(mapa);
    } catch (err) {
      console.error("Error cargando facturas:", err);
    }
  };

  const itemVacio = () => ({ producto: '', cantidad: 1, precio: '', moneda: 'PESOS', iva: '21%' });

  // Ítems de la solicitud que faltan comprar, vinculados a su posición en la
  // solicitud para que el sistema sepa qué queda pendiente.
  const itemsDeSolicitud = (sol) => {
    if (Array.isArray(sol.avance)) {
      return sol.avance
        .filter(a => a.pendiente > 0)
        .map(a => ({
          ...itemVacio(),
          producto: a.producto,
          cantidad: a.pendiente,
          solicitudOrigen: sol.id,
          solicitudItemIdx: a.idx
        }));
    }
    let itemsExtraidos = [];
    try {
      itemsExtraidos = typeof sol.items === 'string' ? JSON.parse(sol.items) : (sol.items || []);
    } catch (e) {
      itemsExtraidos = [{ producto: sol.justificacion || 'Producto sin nombre', cantidad: 1 }];
    }
    return itemsExtraidos.map(i => ({
      ...itemVacio(),
      producto: i.producto || '',
      cantidad: Number(i.cantidad) || 1,
      solicitudOrigen: sol.id
    }));
  };

  // Marca o desmarca una solicitud: agrega o quita solo sus ítems, sin tocar los demás
  const toggleSolicitud = (sol) => {
    const seleccionada = form.solicitudIds.includes(sol.id);
    if (seleccionada) {
      setForm({
        ...form,
        solicitudIds: form.solicitudIds.filter(id => id !== sol.id),
        solicitudesCompletas: form.solicitudesCompletas.filter(id => id !== sol.id)
      });
      const restantes = items.filter(i => i.solicitudOrigen !== sol.id);
      setItems(restantes.length ? restantes : [itemVacio()]);
    } else {
      setForm({ ...form, solicitudIds: [...form.solicitudIds, sol.id] });
      const actuales = items.filter(i => i.producto.trim() !== '' || i.solicitudOrigen);
      setItems([...actuales, ...itemsDeSolicitud(sol)]);
    }
  };

  // Lo que le quedará pendiente a cada solicitud marcada si se guarda la orden
  // tal como está (pendiente actual menos lo que se carga en esta orden).
  const pendientesTrasOrden = (sol) => {
    if (!Array.isArray(sol.avance)) return [];
    return sol.avance
      .map(a => {
        const enEstaOrden = items
          .filter(it => it.solicitudOrigen === sol.id && it.solicitudItemIdx === a.idx)
          .reduce((total, it) => total + (Number(it.cantidad) || 0), 0);
        return { ...a, restante: Math.max(a.pendiente - enEstaOrden, 0) };
      })
      .filter(a => a.restante > 0);
  };

  const toggleCompleta = (solId) => {
    const completas = form.solicitudesCompletas.includes(solId)
      ? form.solicitudesCompletas.filter(id => id !== solId)
      : [...form.solicitudesCompletas, solId];
    setForm({ ...form, solicitudesCompletas: completas });
  };

  // Referencias SC-x de una orden (historial) o del formulario
  const refsSolicitudes = (info) => {
    const ids = info.solicitudes?.length
      ? info.solicitudes.map(s => s.id)
      : info.solicitudIds?.length
        ? info.solicitudIds
        : info.solicitudId ? [info.solicitudId] : [];
    return [...new Set(ids)].sort((a, b) => a - b).map(id => `SC-${id}`);
  };

  const eliminarFila = (index) => {
    if (items.length > 1) {
      setItems(items.filter((_, i) => i !== index));
    }
  };

  const exportarPDF = (itemsFinales, datosOrden = null) => {
    const doc = new jsPDF();
    const info = datosOrden || form;
    const idRef = datosOrden?.id ? `OC-${String(datosOrden.id).padStart(4, '0')}` : 'BORRADOR';
    const scRef = refsSolicitudes(info).join(', ') || 'DIRECTA';
    const margin = 10;
    const lightBlueColor = [224, 242, 254];
    const textColor = [0, 0, 0];

    // Extraer moneda del primer ítem para el encabezado
    const itemsParseados = typeof itemsFinales === 'string' ? JSON.parse(itemsFinales) : itemsFinales;
    const monedaPrincipal = itemsParseados[0]?.moneda || 'PESOS';

    doc.setFillColor(...lightBlueColor);
    doc.rect(0, 0, 210, 45, 'F');
    doc.setTextColor(...textColor);
    doc.setFontSize(22); doc.setFont("helvetica", "bold");
    doc.text("ALPHA QUÍMICA S.R.L.", 15, 20);
    doc.setFontSize(9); doc.setFont("helvetica", "normal");
    doc.text("CUIT: 30-60968636-3", 15, 28);
    doc.text("Av Brigadier Gral San Martin 235 - Villa María, Córdoba", 15, 33);
    doc.setFontSize(18); doc.setFont("helvetica", "bold");
    doc.text("ORDEN DE COMPRA", 195, 25, { align: 'right' });
    doc.setFontSize(14);
    doc.text(`${idRef}`, 195, 35, { align: 'right' });

    doc.setFillColor(248, 250, 252);
    doc.rect(margin, 52, 190, 38, 'F');
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text("PROVEEDOR:", margin + 5, 62);
    doc.text("FECHA:", 135, 62);
    doc.setFont("helvetica", "normal");
    doc.text(`${(info.proveedor || info.proveedorNombre || '').toUpperCase()}`, margin + 40, 62);
    doc.text(`${new Date(info.createdAt || info.fecha || new Date()).toLocaleDateString('es-AR')}`, 155, 62);

    let currentY = 72;
    const textoPago = [info.formaPago, info.plazoPago].filter(val => val && val.trim() !== "").join(" - ");
    doc.setFont("helvetica", "bold");
    doc.text("PAGO:", margin + 5, currentY);
    doc.setFont("helvetica", "normal");
    doc.text(textoPago.toUpperCase() || 'N/A', margin + 40, currentY);

    currentY += 8;
    doc.setFont("helvetica", "bold");
    doc.text("GENERÓ:", margin + 5, currentY);
    doc.setFont("helvetica", "normal");
    doc.text((info.creado_por_nombre || user?.nombre || 'N/A').toUpperCase(), margin + 40, currentY);
    
    doc.setFont("helvetica", "bold");
    doc.text("REF. ORIGEN:", 135, currentY - 8);
    doc.setFont("helvetica", "normal");
    doc.text(doc.splitTextToSize(scRef, 38), 165, currentY - 8);

    currentY += 10;
    if (info.tiempoEstimado) {
        doc.setFont("helvetica", "bold");
        doc.text("ENTREGA:", margin + 5, currentY);
        doc.setFont("helvetica", "normal");
        doc.text(info.tiempoEstimado.toUpperCase(), margin + 40, currentY);
    }

    // Campo MONEDA solicitado a la derecha de ENTREGA
    doc.setFont("helvetica", "bold");
    doc.text("MONEDA:", 135, currentY);
    doc.setFont("helvetica", "normal");
    doc.text(monedaPrincipal.toUpperCase(), 165, currentY);

    autoTable(doc, {
      startY: 95,
      head: [['Descripción', 'Cant.', 'IVA', 'Unitario', 'Subtotal']],
      body: itemsParseados.map(i => {
        const tienePrecio = i.precio !== null && i.precio !== '' && i.precio !== undefined;
        const precioNum = Number(i.precio);
        const monedaSigno = i.moneda === 'USD' ? 'U$D' : '$';
        return [
          i.producto.toUpperCase(), 
          i.cantidad, 
          i.iva || '21%',
          tienePrecio ? `${monedaSigno} ${precioNum.toLocaleString('es-AR', { minimumFractionDigits: 2 })}` : '-', 
          tienePrecio ? `${monedaSigno} ${(i.cantidad * precioNum).toLocaleString('es-AR', { minimumFractionDigits: 2 })}` : '-'
        ];
      }),
      headStyles: { fillColor: lightBlueColor, textColor: textColor, halign: 'center', lineWidth: 0.1, lineColor: [200, 200, 200] },
      styles: { fontSize: 8, textColor: textColor, cellPadding: 3 },
      columnStyles: { 1: { halign: 'center' }, 2: { halign: 'center' }, 3: { halign: 'right' }, 4: { halign: 'right' } }
    });

    let nextY = doc.lastAutoTable.finalY + 10;
    if (info.direccionDescarga) {
        doc.setFont("helvetica", "bold");
        doc.text("ENTREGA EN:", 15, nextY);
        doc.setFont("helvetica", "normal");
        doc.text(info.direccionDescarga.toUpperCase(), 55, nextY);
    }

    const pageHeight = doc.internal.pageSize.getHeight();
    const firmaY = pageHeight - 35;
    doc.setDrawColor(0); doc.line(30, firmaY, 85, firmaY); doc.line(125, firmaY, 180, firmaY); 
    doc.setFontSize(8); doc.setFont("helvetica", "bold");
    doc.text("AUTORIZÓ", 57, firmaY + 5, { align: 'center' });
    doc.text("RETIRA / RECIBE", 152, firmaY + 5, { align: 'center' });
    doc.setFont("helvetica", "normal");
    doc.text(info.autoriza || 'LUCRECIA CAPÓ LLORENTE', 57, firmaY + 12, { align: 'center' });
    doc.text(info.retira || '.......................', 152, firmaY + 12, { align: 'center' });

    doc.save(`OC_ALPHA_${idRef}.pdf`);
  };

  const enviar = async (e) => {
    e.preventDefault();
    if (!form.proveedorNombre) return alert("Seleccione un proveedor");
    try {
      const payload = { 
        ...form,
        creado_por_nombre: user?.nombre || '',
        creado_por_email: user?.email || '',
        items: items.map(it => ({
          producto: it.producto,
          cantidad: Number(it.cantidad) || 1,
          precio: Number(it.precio) || 0,
          moneda: it.moneda || 'PESOS',
          iva: it.iva || '21%',
          ...(it.solicitudOrigen && it.solicitudItemIdx != null
            ? { solicitud_id: it.solicitudOrigen, solicitud_item_idx: it.solicitudItemIdx }
            : {})
        })),
        solicitudesCompletas: form.solicitudesCompletas.filter(id => form.solicitudIds.includes(id))
      };

      // 1. Enviamos la orden. El backend marca cada solicitud como COMPRADO o
      // COMPRA PARCIAL según lo que le quede pendiente.
      const res = await api.post('/api/ordenes-compra', payload);

      const parciales = solicitudesAprobadas
        .filter(s => form.solicitudIds.includes(s.id) && !form.solicitudesCompletas.includes(s.id))
        .filter(s => pendientesTrasOrden(s).length > 0)
        .map(s => `SC-${s.id}`);
      alert(parciales.length
        ? `✅ Orden de compra generada. Quedan ítems pendientes en ${parciales.join(', ')} (compra parcial).`
        : "✅ Orden de compra generada. Solicitudes completas.");

      // 2. Generar PDF
      exportarPDF(items, { ...res.data, solicitudIds: form.solicitudIds, especificaciones: form.especificaciones, retira: form.retira });

      // 3. Limpiar y recargar
      cargarDatos();
      setItems([itemVacio()]);
      setForm({ ...form, proveedorNombre: '', solicitudIds: [], solicitudesCompletas: [], especificaciones: '', tiempoEstimado: '', retira: '' });
    } catch (err) { 
      console.error("Error detallado del servidor:", err.response?.data);
      alert("Error: " + (err.response?.data?.message || "No se pudo guardar la orden")); 
    }
  };

  // Borrado lógico: solo la cuenta de IT; las eliminadas solo le aparecen a ella
  const puedeEliminar = !!user?.puede_eliminar_registros;
  const eliminarOrden = async (orden, restaurar = false) => {
    const ref = `OC-${String(orden.id).padStart(4, '0')}`;
    const texto = restaurar
      ? `¿Restaurar ${ref}? Vuelve a contar como compra de sus solicitudes.`
      : `¿Eliminar ${ref}? Deja de verse para los demás y sus ítems vuelven a quedar pendientes en la solicitud. La podés restaurar desde acá.`;
    if (!window.confirm(texto)) return;
    try {
      await api.patch(`/api/ordenes-compra/${orden.id}/${restaurar ? 'restaurar' : 'eliminar'}`);
      cargarDatos();
    } catch (err) {
      alert("Error: " + (err.response?.data?.message || err.message));
    }
  };

  const ocultarOrden = async (orden) => {
    if (!isAdminPrincipal) return;
    const ok = window.confirm(`Ocultar OC-${String(orden.id).padStart(4, '0')} para los demás administradores?`);
    if (!ok) return;

    try {
      await api.patch(`/api/ordenes-compra/${orden.id}/ocultar`);
      cargarDatos();
    } catch (err) {
      alert("Error: " + (err.message || "No se pudo ocultar la orden"));
    }
  };

  const styles = {
    container: { padding: '20px', backgroundColor: '#f1f5f9', minHeight: '100vh' },
    card: { background: 'white', borderRadius: '16px', padding: '30px', maxWidth: '1150px', margin: '0 auto', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)' },
    header: { display: 'flex', alignItems: 'center', gap: '12px', color: '#0f172a', marginBottom: '25px', fontSize: '22px', fontWeight: '800' },
    sectionVinculo: { marginBottom: '20px', padding: '15px', background: '#e0f2fe', borderRadius: '12px', border: '1px solid #bae6fd' },
    labelVinculo: { fontSize: '12px', fontWeight: '800', color: '#0369a1', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' },
    ayudaVinculo: { fontSize: '12px', color: '#0c4a6e', margin: '0 0 10px 0' },
    listaSolicitudes: { maxHeight: '220px', overflowY: 'auto', background: 'white', borderRadius: '8px', border: '1px solid #7dd3fc' },
    filaSolicitud: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px', padding: '10px 12px', borderBottom: '1px solid #f1f5f9', fontSize: '14px', cursor: 'pointer' },
    filaSolicitudMarcada: { background: '#f0f9ff' },
    badgeParcial: { background: '#fef3c7', color: '#92400e', borderRadius: '6px', padding: '2px 8px', fontSize: '11px', fontWeight: '800' },
    yaEnOrdenes: { marginLeft: 'auto', fontSize: '11px', color: '#64748b' },
    avisoPendiente: { marginTop: '8px', background: '#fffbeb', border: '1px solid #fde68a', color: '#92400e', borderRadius: '8px', padding: '10px 12px', fontSize: '12px' },
    checkCompleta: { display: 'flex', alignItems: 'center', gap: '6px', marginTop: '6px', fontWeight: '700', cursor: 'pointer' },
    sinSolicitudes: { padding: '12px', fontSize: '13px', color: '#94a3b8' },
    resumenVinculo: { marginTop: '10px', fontSize: '12px', fontWeight: '700', color: '#0369a1' },
    sectionItems: { background: '#ffffff', padding: '15px', borderRadius: '12px', marginBottom: '15px', border: '1px solid #e2e8f0' },
    gridRow: { display: 'flex', flexWrap: 'wrap', gap: '10px' },
    input: { padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1', flex: '1', fontSize: '14px', minWidth: '100px' },
    itemRow: { display: 'flex', gap: '8px', marginBottom: '10px', alignItems: 'center' },
    origenItem: { fontSize: '11px', fontWeight: '700', color: '#0369a1', background: '#e0f2fe', borderRadius: '6px', padding: '4px 6px', whiteSpace: 'nowrap' },
    btnDeleteRow: { background: '#fee2e2', border: 'none', color: '#ef4444', borderRadius: '8px', padding: '10px', cursor: 'pointer' },
    btnAdd: { padding: '10px', width: '100%', borderRadius: '8px', border: '1px dashed #94a3b8', cursor: 'pointer', color: '#64748b', background: 'none', fontWeight: '600' },
    btnSubmit: { width: '100%', padding: '15px', background: '#0f172a', color: 'white', border: 'none', borderRadius: '10px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', justifyContent: 'center', gap: '10px', fontSize: '16px' },
    btnPdfIcon: { backgroundColor: '#f1f5f9', border: '1px solid #e2e8f0', padding: '8px', borderRadius: '6px', cursor: 'pointer', color: '#0f172a' },
    filaEliminada: { background: '#f8fafc', color: '#94a3b8' },
    badgeEliminada: { display: 'inline-block', marginTop: '4px', background: '#fee2e2', color: '#b91c1c', borderRadius: '6px', padding: '1px 6px', fontSize: '10px', fontWeight: '800' },
    btnRestaurar: { backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', padding: '8px', borderRadius: '6px', cursor: 'pointer', color: '#047857' },
    btnEliminarOc: { backgroundColor: '#fff1f2', border: '1px solid #fecdd3', padding: '8px', borderRadius: '6px', cursor: 'pointer', color: '#e11d48' },
    btnHideIcon: { backgroundColor: '#fff7ed', border: '1px solid #fed7aa', padding: '8px', borderRadius: '6px', cursor: 'pointer', color: '#c2410c' },
    label: { fontSize: '11px', fontWeight: 'bold', color: '#475569', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '5px', textTransform: 'uppercase' }
  };

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <h2 style={styles.header}><Package size={28} /> Generar Orden de Compra</h2>
        <form onSubmit={enviar}>
          <div style={styles.sectionVinculo}>
            <label style={styles.labelVinculo}><ClipboardList size={14}/> 1. Vincular Solicitudes de Compra (Aprobadas)</label>
            <p style={styles.ayudaVinculo}>
              Podés marcar varias solicitudes del mismo proveedor para generar una sola orden. Sin marcar ninguna, es compra directa.
              Para comprar una solicitud en distintos proveedores, borrá de esta orden los ítems que vas a comprar en otro lado:
              la solicitud queda en COMPRA PARCIAL con lo pendiente, lista para la próxima orden.
              La compra directa es de hasta $200.000 con IVA; por encima se arma un cuadro comparativo en Comparativos.
            </p>
            <div style={styles.listaSolicitudes}>
              {solicitudesAprobadas.length === 0 && (
                <div style={styles.sinSolicitudes}>No hay solicitudes aprobadas pendientes.</div>
              )}
              {solicitudesAprobadas.map(s => {
                const marcada = form.solicitudIds.includes(s.id);
                // Estimadas en más de $200.000, programadas o en un comparativo en curso:
                // se compran desde Comparativos, no con una orden directa
                const bloqueada = (s.requiere_comparativo || !!s.comparativo_en_curso) && !marcada;
                return (
                  <label key={s.id} style={{ ...styles.filaSolicitud, ...(marcada ? styles.filaSolicitudMarcada : {}), ...(bloqueada ? { opacity: 0.55, cursor: 'not-allowed' } : {}) }}>
                    <input type="checkbox" checked={marcada} disabled={bloqueada} onChange={() => toggleSolicitud(s)} />
                    <strong>SC-{s.id}</strong>
                    <span>{s.solicitante}</span>
                    <span style={{ color: '#64748b' }}>{s.area}</span>
                    {s.estado === 'COMPRA PARCIAL' && <span style={styles.badgeParcial}>COMPRA PARCIAL</span>}
                    {s.comparativo_en_curso
                      ? <span style={styles.badgeParcial}>En comparativo CC-{String(s.comparativo_en_curso).padStart(4, '0')}</span>
                      : s.requiere_comparativo && <span style={styles.badgeParcial}>Requiere comparativo ({s.es_programada ? 'programada' : s.monto_estimado})</span>}
                    {s.ordenes?.length > 0 && (
                      <span style={styles.yaEnOrdenes}>
                        Ya en {s.ordenes.map(o => `OC-${String(o.id).padStart(4, '0')} (${o.proveedor})`).join(', ')}
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
            <div style={styles.resumenVinculo}>
              {form.solicitudIds.length
                ? `Seleccionadas: ${refsSolicitudes(form).join(', ')}`
                : 'Compra directa (sin solicitud previa)'}
            </div>
            {solicitudesAprobadas
              .filter(s => form.solicitudIds.includes(s.id))
              .map(s => {
                const restantes = pendientesTrasOrden(s);
                if (!restantes.length) return null;
                const completa = form.solicitudesCompletas.includes(s.id);
                return (
                  <div key={s.id} style={styles.avisoPendiente}>
                    <div>
                      <strong>SC-{s.id}</strong> {completa ? 'se dará por completa aunque falte:' : 'quedará en COMPRA PARCIAL. Falta comprar:'}
                      {' '}{restantes.map(a => `${a.restante} x ${a.producto}`).join(' / ')}
                    </div>
                    <label style={styles.checkCompleta}>
                      <input type="checkbox" checked={completa} onChange={() => toggleCompleta(s.id)} />
                      Dar por completa (lo que falta ya no se va a comprar)
                    </label>
                  </div>
                );
              })}
          </div>

          <div style={styles.sectionItems}>
            <label style={styles.label}><CreditCard size={14}/> 2. Proveedor y Condiciones de Pago</label>
            <div style={styles.gridRow}>
              <select style={styles.input} required value={form.proveedorNombre} onChange={e => setForm({...form, proveedorNombre: e.target.value})}>
                <option value="">Seleccionar proveedor...</option>
                {proveedores.map(p => <option key={p.id} value={p.nombre}>{p.nombre}</option>)}
              </select>
              <input style={styles.input} placeholder="Plazo de Pago" value={form.plazoPago} onChange={e => setForm({...form, plazoPago: e.target.value})} />
              <select style={styles.input} value={form.formaPago} onChange={e => setForm({...form, formaPago: e.target.value})}>
                <option value="TRANSFERENCIA">Transferencia</option>
                <option value="ECHEQ">Echeq / Cheque</option>
                <option value="EFECTIVO">Efectivo</option>
                <option value="CUENTA CORRIENTE">Cuenta Corriente</option>
              </select>
            </div>
          </div>

          <div style={styles.sectionItems}>
            <label style={styles.label}><Truck size={14}/> 3. Logística</label>
            <div style={styles.gridRow}>
              <input style={styles.input} placeholder="Dirección Descarga" value={form.direccionDescarga} onChange={e => setForm({...form, direccionDescarga: e.target.value})} />
              <input style={styles.input} placeholder="Tiempo estimado" value={form.tiempoEstimado} onChange={e => setForm({...form, tiempoEstimado: e.target.value})} />
              <input style={styles.input} placeholder="Quién retira?" value={form.retira} onChange={e => setForm({...form, retira: e.target.value})} />
            </div>
          </div>

          <div style={styles.sectionItems}>
            <label style={styles.label}>4. Detalle de Ítems, Moneda e IVA</label>
            {items.map((item, index) => (
              <div key={index} style={styles.itemRow}>
                <input style={{...styles.input, flex: 3}} placeholder="Producto" required value={item.producto} onChange={e => { const n = [...items]; n[index].producto = e.target.value; setItems(n); }} />
                <input style={{...styles.input, flex: 0.5}} type="number" placeholder="Cant" required value={item.cantidad} onChange={e => { const n = [...items]; n[index].cantidad = e.target.value; setItems(n); }} />
                <input style={{...styles.input, flex: 1}} type="number" step="0.01" placeholder="Precio" value={item.precio} onChange={e => { const n = [...items]; n[index].precio = e.target.value; setItems(n); }} />
                <select style={{...styles.input, flex: 0.8}} value={item.moneda} onChange={e => { const n = [...items]; n[index].moneda = e.target.value; setItems(n); }}>
                  <option value="PESOS">PESOS ($)</option>
                  <option value="USD">USD (U$D)</option>
                </select>
                <select style={{...styles.input, flex: 0.8}} value={item.iva} onChange={e => { const n = [...items]; n[index].iva = e.target.value; setItems(n); }}>
                  <option value="21%">IVA 21%</option>
                  <option value="10.5%">IVA 10.5%</option>
                  <option value="0%">IVA 0%</option>
                </select>
                {item.solicitudOrigen && <span style={styles.origenItem}>SC-{item.solicitudOrigen}</span>}
                <button type="button" onClick={() => eliminarFila(index)} style={styles.btnDeleteRow}><Trash2 size={16}/></button>
              </div>
            ))}
            <button type="button" onClick={() => setItems([...items, itemVacio()])} style={styles.btnAdd}><Plus size={16}/> Agregar Ítem</button>
          </div>
          <button type="submit" style={styles.btnSubmit}><Save size={20}/> GUARDAR Y GENERAR ORDEN PDF</button>
        </form>
      </div>

      <div style={{...styles.card, marginTop: '30px'}}>
        <h2 style={styles.header}><History size={28} /> Historial de Órdenes</h2>
        <table style={{width: '100%', borderCollapse: 'collapse'}}>
          <thead>
            <tr style={{borderBottom: '2px solid #e2e8f0', textAlign: 'left', fontSize: '12px', color: '#64748b'}}>
              <th style={{padding: '12px'}}>Nº ORDEN</th>
              <th style={{padding: '12px'}}>SOLICITUD</th>
              <th style={{padding: '12px'}}>FECHA</th>
              <th style={{padding: '12px'}}>PROVEEDOR</th>
              <th style={{padding: '12px'}}>GENERÓ</th>
              <th style={{padding: '12px'}}>FACTURAS</th>
              <th style={{padding: '12px', textAlign: 'right'}}>PDF</th>
              {isAdminPrincipal && <th style={{padding: '12px', textAlign: 'right'}}>OCULTAR</th>}
              {puedeEliminar && <th style={{padding: '12px', textAlign: 'right'}}>ELIMINAR</th>}
            </tr>
          </thead>
          <tbody>
            {historial.map((oc) => (
              <tr key={oc.id} style={{borderBottom: '1px solid #f1f5f9', fontSize: '14px', ...(oc.eliminada ? styles.filaEliminada : {})}}>
                <td style={{padding: '12px', fontWeight: 'bold'}}>
                  <span style={oc.eliminada ? {textDecoration: 'line-through'} : {}}>OC-{String(oc.id).padStart(4, '0')}</span>
                  {oc.eliminada && <div style={styles.badgeEliminada} title={`Eliminada por ${oc.eliminada_por_email || ''} el ${oc.eliminada_fecha ? new Date(oc.eliminada_fecha).toLocaleString('es-AR') : ''}`}>ELIMINADA</div>}
                </td>
                <td style={{padding: '12px'}}>{refsSolicitudes(oc).length ? <span style={{color: '#0369a1', fontWeight: '600'}}>{refsSolicitudes(oc).join(', ')}</span> : <span style={{color: '#94a3b8'}}>Directa</span>}</td>
                <td style={{padding: '12px'}}>
                  <FechaEditable
                    valor={oc.createdAt || oc.fecha}
                    editable={!!user?.puede_modificar_fechas}
                    onGuardar={async (fecha) => { await api.patch(`/api/ordenes-compra/${oc.id}/fecha`, { fecha }); cargarDatos(); }}
                  />
                </td>
                <td style={{padding: '12px'}}>{oc.proveedorNombre || oc.proveedor}</td>
                <td style={{padding: '12px'}}>{oc.creado_por_nombre || 'S/D'}</td>
                <td style={{padding: '12px', fontSize: '12px'}}>
                  {facturasPorOrden[oc.id]?.length
                    ? <span style={{color: '#92400e', fontWeight: '600'}}>{facturasPorOrden[oc.id].join(', ')}</span>
                    : <span style={{color: '#94a3b8'}}>-</span>}
                </td>
                <td style={{padding: '12px', textAlign: 'right'}}>
                  <button onClick={() => exportarPDF(oc.items, oc)} style={styles.btnPdfIcon}><Download size={16}/></button>
                </td>
                {isAdminPrincipal && (
                  <td style={{padding: '12px', textAlign: 'right'}}>
                    {oc.oculto_para_admins ? (
                      <span style={{fontSize: '11px', color: '#94a3b8', fontWeight: '700'}}>Oculta</span>
                    ) : (
                      <button onClick={() => ocultarOrden(oc)} style={styles.btnHideIcon} title="Ocultar a otros admins"><EyeOff size={16}/></button>
                    )}
                  </td>
                )}
                {puedeEliminar && (
                  <td style={{padding: '12px', textAlign: 'right'}}>
                    {oc.eliminada ? (
                      <button onClick={() => eliminarOrden(oc, true)} style={styles.btnRestaurar} title="Restaurar orden"><RotateCcw size={16}/></button>
                    ) : (
                      <button onClick={() => eliminarOrden(oc)} style={styles.btnEliminarOc} title="Eliminar orden (se puede restaurar)"><Trash2 size={16}/></button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default OrdenesCompra;
