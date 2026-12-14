import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import api from './api';

// Componentes Base
import Navbar from './Navbar';
import Dashboard from './Dashboard';
import Login from './Login';
import UsuariosGestion from './UsuariosGestion';

// Componentes de Compras / Administración
import Proveedores from './Proveedores';
import OrdenesCompra from './OrdenesCompra';
import OrdenesPago from './OrdenesPago';
import SolicitudCompra from './SolicitudCompra';
import Recibos from './Recibos';
import Facturas from './Facturas';
import Comparativos from './Comparativos';
import Aprobaciones from './Aprobaciones';
import Auditoria from './Auditoria';

// Cierre de sesión automático por inactividad. La última actividad se guarda
// en localStorage para que todas las pestañas abiertas cuenten juntas.
const LIMITE_INACTIVIDAD = 3 * 60 * 60 * 1000; // 3 horas
const CLAVE_ACTIVIDAD = 'ultimaActividad';
const AVISO_INACTIVIDAD = 'La sesión se cerró por 3 horas de inactividad. Volvé a ingresar.';

const leerActividad = () => Number(localStorage.getItem(CLAVE_ACTIVIDAD)) || 0;
const marcarActividad = () => localStorage.setItem(CLAVE_ACTIVIDAD, String(Date.now()));
const inactivo = () => {
  const ultima = leerActividad();
  return ultima > 0 && Date.now() - ultima > LIMITE_INACTIVIDAD;
};

function App() {
  // Inicializamos el estado desde localStorage para persistir la sesión al recargar
  const [aviso, setAviso] = useState(() => (inactivo() ? AVISO_INACTIVIDAD : ''));
  const [user, setUser] = useState(() => {
    // Si al abrir la página ya pasaron 3 horas sin uso, se pide ingresar de nuevo
    if (inactivo()) {
      localStorage.removeItem('user');
      localStorage.removeItem('token');
      localStorage.removeItem(CLAVE_ACTIVIDAD);
      return null;
    }
    const savedUser = localStorage.getItem('user');
    try {
      return savedUser ? JSON.parse(savedUser) : null;
    } catch (error) {
      console.error("Error al cargar usuario de localStorage", error);
      return null;
    }
  });

  // Refresca los datos y permisos del usuario (ej: si lo marcaron como
  // Coordinador o Directorio después de iniciar sesión)
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    api.get('/api/usuarios/me')
      .then((res) => {
        if (!res.data) return;
        setUser((prev) => {
          const actualizado = { ...prev, ...res.data };
          localStorage.setItem('user', JSON.stringify(actualizado));
          return actualizado;
        });
      })
      .catch(() => {});
  }, [userId]);

  // Registra la actividad (como mucho una vez cada 30 s) y revisa cada
  // minuto si se superó el límite
  useEffect(() => {
    if (!userId) return;
    if (!leerActividad()) marcarActividad();
    let ultimaMarca = 0;
    const alUsar = () => {
      if (Date.now() - ultimaMarca < 30000) return;
      if (inactivo()) return; // ya venció: no se revive la sesión
      ultimaMarca = Date.now();
      marcarActividad();
    };
    const revisar = () => {
      if (inactivo() || !localStorage.getItem('token')) {
        cerrarSesion(inactivo() ? AVISO_INACTIVIDAD : '');
      }
    };
    const eventos = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart', 'wheel'];
    eventos.forEach((e) => window.addEventListener(e, alUsar, { passive: true }));
    document.addEventListener('visibilitychange', revisar);
    window.addEventListener('storage', revisar); // cierre en otra pestaña
    const intervalo = setInterval(revisar, 60000);
    return () => {
      eventos.forEach((e) => window.removeEventListener(e, alUsar));
      document.removeEventListener('visibilitychange', revisar);
      window.removeEventListener('storage', revisar);
      clearInterval(intervalo);
    };
  }, [userId]);

  const handleLogin = (userData) => {
    marcarActividad();
    setAviso('');
    setUser(userData);
    // Ya lo guardamos en Login.jsx, pero lo reforzamos aquí por seguridad
    localStorage.setItem('user', JSON.stringify(userData));
  };

  function cerrarSesion(motivo = '') {
    // IMPORTANTE: Limpiar todo para que el interceptor de api.js no envíe datos viejos
    localStorage.removeItem('user');
    localStorage.removeItem('token');
    localStorage.removeItem(CLAVE_ACTIVIDAD);
    setAviso(motivo);
    setUser(null);
  }

  const handleLogout = () => cerrarSesion();

  // Si no hay usuario, mostramos la pantalla de Login
  if (!user) {
    return <Login onLogin={handleLogin} aviso={aviso} />;
  }

  // Normalización de roles y permisos
  const userRole = (user?.rol || user?.role || '').toLowerCase().trim();
  const isAdmin = userRole === 'admin';
  const esAprobador = !!(user?.es_coordinador_compras || user?.es_directorio);

  return (
    <Router>
      <div style={styles.app}>
        {/* Pasamos el usuario y la función de logout al Navbar */}
        <Navbar user={user} onLogout={handleLogout} />
        
        <main style={styles.main}>
          <Routes>
            {/* --- RUTAS ACCESIBLES PARA TODOS --- */}
            <Route path="/" element={<Dashboard user={user} />} />
            <Route path="/solicitudes" element={<SolicitudCompra user={user} />} />

            {/* --- RUTAS DE ADMINISTRACIÓN: Solo Admin --- */}
            {isAdmin && (
              <>
                <Route path="/proveedores" element={<Proveedores user={user} />} />
                <Route path="/compras" element={<OrdenesCompra user={user} />} />
                <Route path="/pagos" element={<OrdenesPago />} />
                <Route path="/recibos" element={<Recibos />} />
                <Route path="/facturas" element={<Facturas user={user} />} />
                <Route path="/usuarios" element={<UsuariosGestion />} />
                <Route path="/comparativos" element={<Comparativos user={user} />} />
              </>
            )}

            {/* --- APROBADORES: Coordinador de compras / Directorio --- */}
            {esAprobador && (
              <Route path="/aprobaciones" element={<Aprobaciones user={user} />} />
            )}

            {/* --- HISTORIAL: solo la cuenta de IT --- */}
            {user?.puede_auditar && (
              <Route path="/historial" element={<Auditoria />} />
            )}

            {/* Redirección por defecto si la ruta no existe o no tiene permiso */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </Router>
  );
}

const styles = {
  app: { 
    backgroundColor: '#f8fafc', 
    minHeight: '100vh', 
    fontFamily: "'Inter', sans-serif" 
  },
  main: { 
    padding: '20px',
    maxWidth: '1200px',
    margin: '0 auto'
  }
};

export default App;
