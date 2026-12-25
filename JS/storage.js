/**
 * Capa de Almacenamiento en Tiempo Real (Firebase Realtime Database + Caché Local),
 * Autenticación Firebase Auth + RBAC, Reglas Anti-Cruce y Gestión de Novedades
 */
const ViseStorage = (() => {
  const STORAGE_KEY = 'vise_programacion_operativa_db_v3';
  const SESSION_KEY = 'vise_programacion_session_v1';

  const FIREBASE_CONFIG = {
    apiKey: 'AIzaSyAByEI8z4ZLvCQNG-Ykzdl4W1dSRNB2MTw',
    authDomain: 'web-programacion-vise.firebaseapp.com',
    databaseURL: 'https://web-programacion-vise-default-rtdb.firebaseio.com',
    projectId: 'web-programacion-vise',
    storageBucket: 'web-programacion-vise.firebasestorage.app',
    messagingSenderId: '385373958126',
    appId: '1:385373958126:web:c6c93f60d9019cf9c9e8ff',
  };

  const ZONAS = ['SUBA', 'TABIO', 'NEMOCÓN - SUESCA Y CC'];
  const STANDARD_FRANJAS = ['06:00 - 18:00', '18:00 - 06:00', 'DESCANSO'];
  const BACKUP_FRANJAS = ['06:00 - 18:00', '18:00 - 06:00', 'DESCANSO', 'OTRO'];
  const BACKUP_COLORS = ['amber', 'teal', 'indigo'];
  const COLOR_ORDER = { gris: 1, fucsia: 2, cian: 3, amber: 4, teal: 5, indigo: 6 };

  let dbRef = null;
  let authUnsubscribe = null;
  let onDataUpdatedRef = null;
  let isApplyingRemoteUpdate = false;
  let isSigningIn = false;

  function isFirebaseConfigured() {
    return (
      typeof firebase !== 'undefined' &&
      typeof firebase.auth === 'function' &&
      typeof firebase.database === 'function' &&
      FIREBASE_CONFIG.databaseURL &&
      FIREBASE_CONFIG.apiKey &&
      !FIREBASE_CONFIG.apiKey.includes('PEGA_AQUI')
    );
  }

  function ensureFirebaseApp() {
    if (!isFirebaseConfigured()) return false;
    if (!firebase.apps.length) {
      firebase.initializeApp(FIREBASE_CONFIG);
    }
    return true;
  }

  function getDefaultData() {
    return {
      schemaVersion: '3.4',
      puestos: [],
      colaboradores: [],
      turnos: {},
      novedades: [],
      adicionalesManuales: [],
    };
  }

  function normalizeData(raw) {
    if (!raw || typeof raw !== 'object') return getDefaultData();
    return {
      schemaVersion: raw.schemaVersion || '3.4',
      puestos: Array.isArray(raw.puestos)
        ? raw.puestos.filter(Boolean)
        : Object.values(raw.puestos || {}),
      colaboradores: Array.isArray(raw.colaboradores)
        ? raw.colaboradores.filter(Boolean)
        : Object.values(raw.colaboradores || {}),
      turnos: raw.turnos && typeof raw.turnos === 'object' ? raw.turnos : {},
      novedades: Array.isArray(raw.novedades)
        ? raw.novedades.filter(Boolean)
        : Object.values(raw.novedades || {}),
      adicionalesManuales: Array.isArray(raw.adicionalesManuales)
        ? raw.adicionalesManuales.filter(Boolean)
        : Object.values(raw.adicionalesManuales || {}),
    };
  }

  function detachRealtimeListener() {
    if (dbRef) {
      dbRef.off();
      dbRef = null;
    }
  }

  function attachRealtimeListener() {
    if (dbRef || !ensureFirebaseApp() || !firebase.auth().currentUser) return;

    dbRef = firebase.database().ref('vise_operaciones_v1');
    dbRef.on(
      'value',
      (snapshot) => {
        const remoteVal = snapshot.val();
        if (remoteVal !== null && typeof remoteVal === 'object') {
          const normalized = normalizeData(remoteVal);
          isApplyingRemoteUpdate = true;
          localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
          isApplyingRemoteUpdate = false;
          if (typeof onDataUpdatedRef === 'function') {
            onDataUpdatedRef(normalized);
          }
        } else {
          const localCurrent = loadData();
          if (localCurrent.puestos.length > 0 || localCurrent.colaboradores.length > 0) {
            pushToCloud(localCurrent);
          }
        }
      },
      (err) => {
        console.error('Error leyendo Firebase Realtime Database:', err);
      }
    );
  }

  function mapAuthError(err) {
    const code = err && err.code ? err.code : '';
    switch (code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Correo o contraseña incorrectos.';
      case 'auth/invalid-email':
        return 'El formato del correo electrónico no es válido.';
      case 'auth/user-disabled':
        return 'Esta cuenta se encuentra deshabilitada. Contacte al Coordinador.';
      case 'auth/too-many-requests':
        return 'Demasiados intentos fallidos. Espere unos minutos e intente de nuevo.';
      case 'auth/network-request-failed':
        return 'Sin conexión con Firebase. Verifique su acceso a Internet.';
      default:
        return err && err.message ? err.message : 'No fue posible iniciar sesión.';
    }
  }

  function pushToCloud(data) {
    if (!dbRef || isApplyingRemoteUpdate) return;
    if (!ensureFirebaseApp() || !firebase.auth().currentUser) {
      console.warn('No hay sesión activa en Firebase Auth; el cambio solo quedó en caché local.');
      return;
    }
    const cleanPayload = JSON.parse(JSON.stringify(normalizeData(data)));
    cleanPayload.lastUpdated = new Date().toISOString();
    dbRef.set(cleanPayload).catch((err) => {
      console.error('Error sincronizando con Firebase:', err);
    });
  }

  function initRealtimeSync(onDataUpdatedCallback, onAuthLostCallback) {
    if (!ensureFirebaseApp()) {
      console.warn('Firebase no está configurado o falta firebase-auth-compat.js en index.html.');
      return;
    }

    onDataUpdatedRef = onDataUpdatedCallback;
    if (authUnsubscribe) {
      authUnsubscribe();
    }

    authUnsubscribe = firebase.auth().onAuthStateChanged((user) => {
      if (user) {
        if (!isSigningIn) {
          attachRealtimeListener();
        }
      } else {
        detachRealtimeListener();
        if (!isSigningIn) {
          sessionStorage.removeItem(SESSION_KEY);
          if (typeof onAuthLostCallback === 'function') {
            onAuthLostCallback();
          }
        }
      }
    });
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const init = getDefaultData();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(init));
        return init;
      }
      return normalizeData(JSON.parse(raw));
    } catch (e) {
      console.error('Error leyendo storage:', e);
      return getDefaultData();
    }
  }

  function saveData(data) {
    const normalized = normalizeData(data);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    pushToCloud(normalized);
  }

  async function login(email, password) {
    if (!ensureFirebaseApp()) {
      throw new Error('Error de configuración: Firebase Auth no está disponible.');
    }

    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanPass = (password || '').trim();
    if (!cleanEmail || !cleanPass) {
      throw new Error('Ingrese correo electrónico y contraseña.');
    }

    isSigningIn = true;
    try {
      let credential;
      try {
        await firebase.auth().setPersistence(firebase.auth.Auth.Persistence.SESSION);
        credential = await firebase.auth().signInWithEmailAndPassword(cleanEmail, cleanPass);
      } catch (err) {
        throw new Error(mapAuthError(err));
      }

      const uid = credential.user.uid;
      let profileSnap;
      try {
        profileSnap = await firebase.database().ref(`usuarios/${uid}`).once('value');
      } catch (err) {
        console.error('Error leyendo perfil operativo:', err);
        await firebase.auth().signOut();
        throw new Error('No se pudo leer el perfil operativo del usuario en Firebase.');
      }

      if (!profileSnap.exists()) {
        await firebase.auth().signOut();
        throw new Error(
          `La cuenta no tiene perfil operativo asignado en Realtime Database (usuarios/${uid}).`
        );
      }

      const profile = profileSnap.val();
      if (!profile || !profile.rol || !profile.zona) {
        await firebase.auth().signOut();
        throw new Error(
          `El perfil en usuarios/${uid} está incompleto. Verifique que tenga los campos rol y zona.`
        );
      }

      const session = {
        uid,
        email: credential.user.email,
        username: profile.username || credential.user.email,
        nombre: profile.nombre || credential.user.email,
        rol: profile.rol,
        zona: profile.zona,
      };

      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
      if (!dbRef) {
        attachRealtimeListener();
      }
      return session;
    } finally {
      isSigningIn = false;
    }
  }

  function getSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      // Invalida sesiones previas a Firebase Auth que no incluyan uid
      if (!parsed || !parsed.uid) {
        sessionStorage.removeItem(SESSION_KEY);
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  async function logout() {
    detachRealtimeListener();
    sessionStorage.removeItem(SESSION_KEY);
    if (ensureFirebaseApp() && firebase.auth().currentUser) {
      try {
        await firebase.auth().signOut();
      } catch (err) {
        console.error('Error cerrando sesión en Firebase:', err);
      }
    }
  }

  function sortColaboradoresByColor(list) {
    return [...list].sort((a, b) => {
      const oa = COLOR_ORDER[a.color] || 99;
      const ob = COLOR_ORDER[b.color] || 99;
      if (oa !== ob) return oa - ob;
      return (a.nombre || '').localeCompare(b.nombre || '');
    });
  }

  // CRUD PUESTOS
  function savePuesto({ id, zona, codigo, nombre, tipo }) {
    const data = loadData();
    const cleanZona = (zona || '').trim();
    const cleanCodigo = (codigo || '').trim();
    const cleanNombre = (nombre || '').trim();

    if (!ZONAS.includes(cleanZona)) throw new Error('Zona operativa no válida.');
    if (!cleanCodigo || !cleanNombre) throw new Error('Código y nombre del puesto son obligatorios.');

    const franjasPuesto = tipo === 'BACKUP' ? [...BACKUP_FRANJAS] : [...STANDARD_FRANJAS];

    if (id) {
      const idx = data.puestos.findIndex((p) => p.id === id);
      if (idx === -1) throw new Error('Puesto no encontrado.');
      data.puestos[idx] = {
        ...data.puestos[idx],
        zona: cleanZona,
        codigo: cleanCodigo,
        nombre: cleanNombre,
        tipo,
        franjas: franjasPuesto,
      };
    } else {
      const newPuesto = {
        id: 'puesto-' + Date.now(),
        zona: cleanZona,
        codigo: cleanCodigo,
        nombre: cleanNombre,
        tipo,
        franjas: franjasPuesto,
      };
      data.puestos.push(newPuesto);
    }

    saveData(data);
    return data;
  }

  function deletePuesto(puestoId) {
    const data = loadData();
    data.puestos = data.puestos.filter((p) => p.id !== puestoId);
    delete data.turnos[puestoId];
    saveData(data);
    return data;
  }

  // CRUD COLABORADORES (Soporta creación y edición si recibe id)
  function addColaborador({ id, cc, nombre, cargo, puestoId, color, fechaIngreso }) {
    const data = loadData();
    const cleanCC = (cc || '').trim();
    const cleanNombre = (nombre || '').trim().toUpperCase();

    if (!cleanCC || !cleanNombre || !puestoId) {
      throw new Error('Cédula, nombre y puesto son obligatorios.');
    }

    const puesto = data.puestos.find((p) => p.id === puestoId);
    if (!puesto) {
      throw new Error('Debe seleccionar un puesto válido.');
    }

    const duplicadoActivo = data.colaboradores.find(
      (c) => c.cc === cleanCC && c.estado === 'ACTIVO' && c.id !== id
    );
    if (duplicadoActivo) {
      const p = data.puestos.find((x) => x.id === duplicadoActivo.puestoId);
      throw new Error(
        `Bloqueo anti-cruce: La cédula ${cleanCC} ya está activa en el puesto "${p ? p.nombre : duplicadoActivo.puestoId}".`
      );
    }

    // Validaciones exclusivas para puestos BACKUP
    if (puesto.tipo === 'BACKUP') {
      const existingBackupColab = data.colaboradores.find(
        (c) => c.puestoId === puesto.id && c.estado === 'ACTIVO' && c.id !== id
      );
      if (existingBackupColab) {
        throw new Error(
          `El puesto BACKUP "${puesto.nombre}" solo permite 1 colaborador asignado (${existingBackupColab.nombre}).`
        );
      }
      if (!BACKUP_COLORS.includes(color)) {
        throw new Error(
          'Para puestos BACKUP seleccione uno de los 3 colores exclusivos (Ámbar, Verde Azulado o Índigo).'
        );
      }
    } else {
      const colorConflict = data.colaboradores.find(
        (c) =>
          c.puestoId === puestoId &&
          c.color === color &&
          c.estado === 'ACTIVO' &&
          c.id !== id
      );
      if (colorConflict) {
        throw new Error(
          `El color "${(color || '').toUpperCase()}" ya está asignado a ${colorConflict.nombre} en este puesto.`
        );
      }
    }

    if (id) {
      const idx = data.colaboradores.findIndex((c) => c.id === id);
      if (idx === -1) throw new Error('Colaborador no encontrado para edición.');
      const oldCC = data.colaboradores[idx].cc;
      const oldPuestoId = data.colaboradores[idx].puestoId;

      data.colaboradores[idx] = {
        ...data.colaboradores[idx],
        cc: cleanCC,
        nombre: cleanNombre,
        cargo: cargo || 'Vigilante',
        puestoId,
        color: color || (puesto.tipo === 'BACKUP' ? 'amber' : 'gris'),
        fechaIngreso: fechaIngreso || data.colaboradores[idx].fechaIngreso || '',
      };

      // Si cambió de puesto, limpiar celdas del puesto anterior donde figuraba como TITULAR
      if (oldPuestoId && oldPuestoId !== puestoId && data.turnos[oldPuestoId]) {
        Object.values(data.turnos[oldPuestoId]).forEach((daySlots) => {
          Object.keys(daySlots).forEach((franja) => {
            const cell = daySlots[franja];
            if (cell && cell.cc === oldCC && cell.estado === 'TITULAR') {
              daySlots[franja] = { estado: 'VACIO' };
            }
          });
        });
      }

      // Sincronizar color/CC en la malla del puesto actual
      const puestoTurnos = data.turnos[puestoId];
      if (puestoTurnos) {
        Object.values(puestoTurnos).forEach((daySlots) => {
          Object.values(daySlots).forEach((cell) => {
            if (cell && (cell.cc === oldCC || cell.cc === cleanCC)) {
              cell.cc = cleanCC;
              if (cell.estado === 'TITULAR' || cell.estado === 'BACKUP') {
                cell.color = data.colaboradores[idx].color;
              }
            }
          });
        });
      }
    } else {
      const nuevo = {
        id: 'col-' + Date.now(),
        cc: cleanCC,
        nombre: cleanNombre,
        cargo: cargo || 'Vigilante',
        puestoId,
        color: color || (puesto.tipo === 'BACKUP' ? 'amber' : 'gris'),
        estado: 'ACTIVO',
        fechaIngreso: fechaIngreso || '',
        fechaRetiro: '',
      };
      data.colaboradores.push(nuevo);
    }

    saveData(data);
    return data;
  }

  function deleteColaborador(id) {
    const data = loadData();
    const target = data.colaboradores.find((c) => c.id === id);

    if (target) {
      // Limpiar referencias huérfanas en mallas de turnos (solo si no existe otro activo con misma CC)
      const tieneOtroActivo = data.colaboradores.some(
        (c) => c.id !== id && c.cc === target.cc && c.estado === 'ACTIVO'
      );
      if (!tieneOtroActivo) {
        Object.keys(data.turnos || {}).forEach((pId) => {
          Object.values(data.turnos[pId] || {}).forEach((daySlots) => {
            Object.keys(daySlots || {}).forEach((franja) => {
              const cell = daySlots[franja];
              if (!cell) return;
              if (
                cell.cc === target.cc &&
                (cell.estado === 'TITULAR' || cell.estado === 'BACKUP' || cell.estado === 'ADICIONAL')
              ) {
                daySlots[franja] = { estado: 'VACIO' };
              }
            });
          });
        });
      }
    }

    data.colaboradores = data.colaboradores.filter((c) => c.id !== id);
    saveData(data);
    return data;
  }

  function intercambiarTripletaColaboradores(puestoId, colabIdA, colabIdB) {
    const data = loadData();
    if (!puestoId || !colabIdA || !colabIdB || colabIdA === colabIdB) {
      throw new Error('Seleccione dos colaboradores distintos del mismo puesto.');
    }
    const colA = data.colaboradores.find((c) => c.id === colabIdA && c.puestoId === puestoId);
    const colB = data.colaboradores.find((c) => c.id === colabIdB && c.puestoId === puestoId);
    if (!colA || !colB) {
      throw new Error('Ambos colaboradores deben pertenecer al puesto seleccionado.');
    }

    const tempColor = colA.color;
    colA.color = colB.color;
    colB.color = tempColor;

    const puestoTurnos = data.turnos[puestoId];
    if (puestoTurnos) {
      Object.values(puestoTurnos).forEach((daySlots) => {
        Object.values(daySlots).forEach((cell) => {
          if (cell.estado === 'TITULAR') {
            if (cell.cc === colA.cc) {
              cell.cc = colB.cc;
              cell.color = colB.color;
            } else if (cell.cc === colB.cc) {
              cell.cc = colA.cc;
              cell.color = colA.color;
            }
          }
        });
      });
    }

    saveData(data);
    return data;
  }

  function limpiarDescansoPorAdicional(data, cc, dateIso) {
    Object.keys(data.turnos || {}).forEach((pId) => {
      const slotDescanso = data.turnos[pId]?.[dateIso]?.['DESCANSO'];
      if (slotDescanso && slotDescanso.cc === cc) {
        data.turnos[pId][dateIso]['DESCANSO'] = { estado: 'VACIO' };
      }
    });
  }

  function verificarContinuidadAdicional(data, cc, dateIso, franja) {
    const prevDate = ColombiaHolidays.addDaysIso(dateIso, -1);
    const nextDate = ColombiaHolidays.addDaysIso(dateIso, 1);

    const tieneTurnoEn = (iso, f) => {
      return Object.keys(data.turnos || {}).some((pId) => {
        const c = data.turnos[pId]?.[iso]?.[f];
        if (!c) return false;
        if (c.estado === 'TITULAR' || c.estado === 'ADICIONAL' || c.estado === 'BACKUP') {
          return c.cc === cc;
        }
        if (c.estado === 'DISPONIBLE') return c.dispCC === cc;
        return false;
      });
    };

    if (franja === '06:00 - 18:00') {
      if (tieneTurnoEn(prevDate, '18:00 - 06:00')) {
        return `El colaborador finaliza turno nocturno (18:00 - 06:00) el día anterior (${ColombiaHolidays.formatDDMMYYYY(prevDate)}) y doblaría 24 horas continuas.`;
      }
      if (tieneTurnoEn(dateIso, '18:00 - 06:00')) {
        return `El colaborador ya tiene turno nocturno (18:00 - 06:00) programado ese mismo día (${ColombiaHolidays.formatDDMMYYYY(dateIso)}) y doblaría 24 horas continuas.`;
      }
    } else if (franja === '18:00 - 06:00') {
      if (tieneTurnoEn(dateIso, '06:00 - 18:00')) {
        return `El colaborador ya laboró el turno diurno (06:00 - 18:00) ese mismo día (${ColombiaHolidays.formatDDMMYYYY(dateIso)}) y doblaría 24 horas continuas.`;
      }
      if (tieneTurnoEn(nextDate, '06:00 - 18:00')) {
        return `El colaborador tiene turno diurno (06:00 - 18:00) al día siguiente (${ColombiaHolidays.formatDDMMYYYY(nextDate)}) y doblaría 24 horas continuas.`;
      }
    }
    return null;
  }

  function updateShiftCell({
    puestoId,
    dateIso,
    franja,
    estado,
    cc,
    dispCC,
    dispNombre,
    horarioCustom,
    nota,
    backupPuestoId,
    backupPuestoNombre,
    backupMotivo,
  }) {
    const data = loadData();
    if (!data.turnos[puestoId]) data.turnos[puestoId] = {};
    if (!data.turnos[puestoId][dateIso]) data.turnos[puestoId][dateIso] = {};

    const puestoActual = data.puestos.find((p) => p.id === puestoId);
    const esPuestoBackup = puestoActual && puestoActual.tipo === 'BACKUP';

    if (estado === 'VACIO') {
      data.turnos[puestoId][dateIso][franja] = { estado: 'VACIO' };
    } else if (estado === 'NO_PRESTADO') {
      const prev = data.turnos[puestoId][dateIso][franja] || {};
      data.turnos[puestoId][dateIso][franja] = {
        estado: 'NO_PRESTADO',
        cc: prev.cc || cc || '',
        nota: nota || 'Servicio no prestado',
        horarioCustom: horarioCustom || '',
      };
    } else if (estado === 'DISPONIBLE') {
      data.turnos[puestoId][dateIso][franja] = {
        estado: 'DISPONIBLE',
        dispCC: (dispCC || '').trim(),
        dispNombre: (dispNombre || '').trim(),
        nota: nota || 'Cubierto por disponible',
        horarioCustom: horarioCustom || '',
      };
    } else if (estado === 'BACKUP') {
      const colabBackup = data.colaboradores.find((c) => c.cc === (cc || '').trim());
      data.turnos[puestoId][dateIso][franja] = {
        estado: 'BACKUP',
        cc: (cc || '').trim(),
        color: colabBackup ? colabBackup.color : 'amber',
        nota: nota || 'Cubierto por Backup',
        horarioCustom: horarioCustom || '',
      };

      // Sincronizar automáticamente en la malla del puesto BACKUP del colaborador
      if (colabBackup && colabBackup.puestoId) {
        const bPuestoId = colabBackup.puestoId;
        if (!data.turnos[bPuestoId]) data.turnos[bPuestoId] = {};
        if (!data.turnos[bPuestoId][dateIso]) data.turnos[bPuestoId][dateIso] = {};
        const franjaDestino = BACKUP_FRANJAS.includes(franja) ? franja : 'OTRO';
        data.turnos[bPuestoId][dateIso][franjaDestino] = {
          estado: 'TITULAR',
          cc: colabBackup.cc,
          color: colabBackup.color,
          puestoCubiertoId: puestoId,
          puestoCubiertoNombre: puestoActual ? puestoActual.nombre : puestoId,
          motivoBackup: backupMotivo || nota || 'Cobertura en puesto',
          horarioCustom: franjaDestino === 'OTRO' ? horarioCustom || '' : '',
          nota: nota || '',
        };
      }
    } else if (estado === 'ADICIONAL') {
      data.turnos[puestoId][dateIso][franja] = {
        estado: 'ADICIONAL',
        cc: (cc || '').trim(),
        nota: nota || 'Turno adicional',
        horarioCustom: horarioCustom || '',
      };
      if (cc) {
        limpiarDescansoPorAdicional(data, cc.trim(), dateIso);
      }
    } else {
      // TITULAR (incluye registro directo desde la plantilla del puesto BACKUP)
      const colab = esPuestoBackup
        ? data.colaboradores.find((c) => c.puestoId === puestoId && c.estado === 'ACTIVO')
        : data.colaboradores.find((c) => c.cc === cc);

      data.turnos[puestoId][dateIso][franja] = {
        estado: 'TITULAR',
        cc: colab ? colab.cc : (cc || '').trim(),
        color: colab ? colab.color : 'gris',
        puestoCubiertoId: esPuestoBackup ? backupPuestoId || '' : '',
        puestoCubiertoNombre: esPuestoBackup ? (backupPuestoNombre || '').trim() : '',
        motivoBackup: esPuestoBackup ? backupMotivo || '' : '',
        horarioCustom: !esPuestoBackup || franja === 'OTRO' ? horarioCustom || '' : '',
        nota: nota || '',
      };
    }

    saveData(data);
    return data;
  }

  function applyNovedadToTurnos(data, nov) {
    let cur = nov.fechaInicio;
    let turnoDetectado =
      nov.turno && nov.turno !== 'AUTO' && nov.turno !== 'MANUAL' ? nov.turno : null;

    // Para "Ingreso a la operación" e "Inducción" no se vacían turnos existentes
    const noVaciarTurnos = nov.tipo === 'Ingreso a la operación' || nov.tipo === 'Inducción';

    while (cur <= nov.fechaFin) {
      const daySlots = data.turnos?.[nov.puestoId]?.[cur];
      if (daySlots && !noVaciarTurnos) {
        const franjasALimpiar =
          nov.turno && nov.turno !== 'AUTO' && nov.turno !== 'Según malla'
            ? [nov.turno]
            : ['06:00 - 18:00', '18:00 - 06:00'];

        franjasALimpiar.forEach((f) => {
          const cell = daySlots[f];
          if (cell && cell.cc === nov.cc) {
            if (!turnoDetectado) turnoDetectado = f;
            daySlots[f] = { estado: 'VACIO', vacatedByNovedadId: nov.id };
          }
        });
      }
      const next = ColombiaHolidays.addDaysIso(cur, 1);
      if (!next || next <= cur) break;
      cur = next;
    }

    if (nov.tipo === 'Inducción') {
      nov.turno = nov.turno && nov.turno !== 'AUTO' ? nov.turno : '06:00 - 18:00';
    } else if (nov.tipo === 'Ingreso a la operación') {
      nov.turno = nov.turno && nov.turno !== 'AUTO' ? nov.turno : 'Ingreso Operación';
    } else {
      nov.turno = turnoDetectado || 'Según malla';
    }
  }

  function revertNovedadFromTurnos(data, nov) {
    if (nov.tipo === 'Ingreso a la operación' || nov.tipo === 'Inducción') return;

    let cur = nov.fechaInicio;
    while (cur <= nov.fechaFin) {
      const daySlots = data.turnos?.[nov.puestoId]?.[cur];
      if (daySlots) {
        const franjasARevisar =
          nov.turno && nov.turno !== 'AUTO' && nov.turno !== 'Según malla'
            ? [nov.turno]
            : ['06:00 - 18:00', '18:00 - 06:00'];

        franjasARevisar.forEach((f) => {
          const cell = daySlots[f];
          // Solo restaura si la celda sigue vacía (no pisa coberturas de Backup, Disponible o Adicional)
          if (cell && cell.estado === 'VACIO') {
            daySlots[f] = {
              estado: 'TITULAR',
              cc: nov.cc,
              color: nov.color || 'gris',
            };
          }
        });
      }
      const next = ColombiaHolidays.addDaysIso(cur, 1);
      if (!next || next <= cur) break;
      cur = next;
    }
  }

  function registrarNovedad({ cc, tipo, turnoManual, fechaInicio, fechaFin, observacion }) {
    const data = loadData();
    const colab =
      data.colaboradores.find((c) => c.cc === cc && c.estado === 'ACTIVO') ||
      data.colaboradores.find((c) => c.cc === cc);

    if (!colab) throw new Error('Colaborador no encontrado.');
    if (!tipo || !fechaInicio || !fechaFin) {
      throw new Error('Tipo de novedad y fechas son obligatorios.');
    }
    if (fechaFin < fechaInicio) {
      throw new Error('La fecha fin no puede ser anterior a la fecha inicio.');
    }

    const novedad = {
      id: 'nov-' + Date.now(),
      puestoId: colab.puestoId,
      cc: colab.cc,
      nombre: colab.nombre,
      color: colab.color,
      tipo,
      turno: turnoManual || 'AUTO',
      fechaInicio,
      fechaFin,
      observacion: (observacion || '').trim(),
    };

    applyNovedadToTurnos(data, novedad);

    if (tipo === 'Retiro') {
      colab.estado = 'RETIRADO';
      colab.fechaRetiro = fechaInicio;
    }

    data.novedades.unshift(novedad);
    saveData(data);
    return { data, novedad, colaborador: colab };
  }

  function editarNovedad({ id, tipo, turnoManual, fechaInicio, fechaFin, observacion }) {
    const data = loadData();
    const idx = data.novedades.findIndex((n) => n.id === id);
    if (idx === -1) throw new Error('Novedad no encontrada.');
    if (!tipo || !fechaInicio || !fechaFin) {
      throw new Error('Tipo de novedad y fechas son obligatorios.');
    }
    if (fechaFin < fechaInicio) {
      throw new Error('La fecha fin no puede ser anterior a la fecha inicio.');
    }

    const oldNov = data.novedades[idx];
    revertNovedadFromTurnos(data, oldNov);

    const updatedNov = {
      ...oldNov,
      tipo,
      turno: turnoManual || 'AUTO',
      fechaInicio,
      fechaFin,
      observacion: (observacion || '').trim(),
    };

    applyNovedadToTurnos(data, updatedNov);

    const colab = data.colaboradores.find((c) => c.cc === updatedNov.cc);
    if (colab) {
      if (tipo === 'Retiro') {
        colab.estado = 'RETIRADO';
        colab.fechaRetiro = fechaInicio;
      } else if (oldNov.tipo === 'Retiro' && tipo !== 'Retiro') {
        colab.estado = 'ACTIVO';
        colab.fechaRetiro = '';
      }
    }

    data.novedades[idx] = updatedNov;
    saveData(data);
    return { data, novedad: updatedNov };
  }

  function deleteNovedad(id) {
    const data = loadData();
    const nov = data.novedades.find((n) => n.id === id);
    if (nov) {
      revertNovedadFromTurnos(data, nov);
      if (nov.tipo === 'Retiro') {
        const colab = data.colaboradores.find((c) => c.cc === nov.cc);
        if (colab) {
          colab.estado = 'ACTIVO';
          colab.fechaRetiro = '';
        }
      }
    }
    data.novedades = data.novedades.filter((n) => n.id !== id);
    saveData(data);
    return data;
  }

  // ADICIONALES MANUALES (OTRAS ZONAS / CONTRATOS)
  function addManualAdicional({ fecha, cc, puestoNombre, franja, horarioCustom, nota }) {
    const data = loadData();
    if (!Array.isArray(data.adicionalesManuales)) data.adicionalesManuales = [];
    const colab = data.colaboradores.find((c) => c.cc === (cc || '').trim());
    if (!colab) throw new Error('Debe seleccionar un colaborador válido.');
    if (!fecha || !puestoNombre) {
      throw new Error('Fecha y nombre del puesto/contrato son obligatorios.');
    }

    const puestoOrigen = data.puestos.find((p) => p.id === colab.puestoId);
    const franjaFinal =
      franja === 'MANUAL' && horarioCustom ? horarioCustom.trim() : franja;

    data.adicionalesManuales.unshift({
      id: 'adic-man-' + Date.now(),
      fecha,
      zona: puestoOrigen ? puestoOrigen.zona : 'TODAS',
      puesto: puestoNombre.trim().toUpperCase(),
      franja: franjaFinal,
      cc: colab.cc,
      nombre: colab.nombre,
      nota: (nota || 'Adicional manual otra zona / contrato').trim(),
    });

    saveData(data);
    return data;
  }

  function deleteManualAdicional(id) {
    const data = loadData();
    if (!Array.isArray(data.adicionalesManuales)) return data;
    data.adicionalesManuales = data.adicionalesManuales.filter((a) => a.id !== id);
    saveData(data);
    return data;
  }

  function exportBackupJSON() {
    const data = loadData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const today = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `Respaldo_VISE_${today}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function importBackupJSON(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const parsed = JSON.parse(e.target.result);
          if (!parsed || !Array.isArray(parsed.puestos) || !Array.isArray(parsed.colaboradores)) {
            throw new Error('El archivo JSON no tiene una estructura válida de VISE.');
          }
          saveData({
            schemaVersion: parsed.schemaVersion || '3.4',
            puestos: parsed.puestos,
            colaboradores: parsed.colaboradores,
            turnos: parsed.turnos || {},
            novedades: Array.isArray(parsed.novedades) ? parsed.novedades : [],
            adicionalesManuales: Array.isArray(parsed.adicionalesManuales)
              ? parsed.adicionalesManuales
              : [],
          });
          resolve(loadData());
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado.'));
      reader.readAsText(file);
    });
  }

  return {
    ZONAS,
    STANDARD_FRANJAS,
    BACKUP_FRANJAS,
    BACKUP_COLORS,
    initRealtimeSync,
    loadData,
    saveData,
    load: loadData,
    save: saveData,
    login,
    getSession,
    logout,
    sortColaboradoresByColor,
    savePuesto,
    deletePuesto,
    addColaborador,
    deleteColaborador,
    intercambiarTripletaColaboradores,
    verificarContinuidadAdicional,
    updateShiftCell,
    registrarNovedad,
    editarNovedad,
    deleteNovedad,
    addManualAdicional,
    deleteManualAdicional,
    exportBackupJSON,
    importBackupJSON,
  };
})();
