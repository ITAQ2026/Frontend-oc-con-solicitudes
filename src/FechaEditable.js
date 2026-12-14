import React, { useState } from 'react';
import { Pencil, Check, X } from 'lucide-react';

// Muestra una fecha y, si se permite, un lápiz para corregirla en el lugar.
// valor: fecha de la base. soloDia: columnas "date" (se leen en UTC para que
// no se corra un día). onGuardar recibe 'AAAA-MM-DD' y devuelve una promesa.
const FechaEditable = ({ valor, soloDia = false, editable = false, onGuardar }) => {
  const [editando, setEditando] = useState(false);
  const [nueva, setNueva] = useState('');
  const [guardando, setGuardando] = useState(false);

  const fecha = valor ? new Date(valor) : null;
  const texto = fecha ? fecha.toLocaleDateString('es-AR', soloDia ? { timeZone: 'UTC' } : {}) : 'S/D';

  // Día que se muestra, en formato del input date
  const aInput = () => {
    if (!fecha) return '';
    if (soloDia) return fecha.toISOString().slice(0, 10);
    const dos = (n) => String(n).padStart(2, '0');
    return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`;
  };

  if (!editable) return <span>{texto}</span>;

  if (!editando) {
    return (
      <span style={styles.fila}>
        {texto}
        <button type="button" style={styles.lapiz} title="Corregir fecha" onClick={() => { setNueva(aInput()); setEditando(true); }}>
          <Pencil size={13} />
        </button>
      </span>
    );
  }

  const guardar = async () => {
    if (!nueva) return;
    if (nueva === aInput()) { setEditando(false); return; }
    setGuardando(true);
    try {
      await onGuardar(nueva);
      setEditando(false);
    } catch (err) {
      alert('Error: ' + (err.response?.data?.message || err.message));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <span style={styles.fila}>
      <input type="date" value={nueva} onChange={(e) => setNueva(e.target.value)} style={styles.input} disabled={guardando} />
      <button type="button" style={{ ...styles.boton, background: '#16a34a' }} onClick={guardar} disabled={guardando} title="Guardar">
        <Check size={14} />
      </button>
      <button type="button" style={{ ...styles.boton, background: '#94a3b8' }} onClick={() => setEditando(false)} disabled={guardando} title="Cancelar">
        <X size={14} />
      </button>
    </span>
  );
};

const styles = {
  fila: { display: 'inline-flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' },
  lapiz: { background: 'none', border: 'none', color: '#2563eb', cursor: 'pointer', padding: '2px', display: 'inline-flex' },
  input: { padding: '4px 6px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px' },
  boton: { border: 'none', color: 'white', borderRadius: '6px', padding: '4px 6px', cursor: 'pointer', display: 'inline-flex' },
};

export default FechaEditable;
