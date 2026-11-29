/**
 * Capa de Persistencia Desacoplada (Deployment-Ready) y Autenticación RBAC
 */
const ViseStorage = (() => {
  const ZONAS = ['SUBA', 'TABIO', 'NEMOCÓN - SUESCA Y CC'];
  const STORAGE_KEY = 'vise_programacion_operativa_db_v3';
  const SESSION_KEY = 'vise_active_session_v3';

  // Orden oficial de tripletas por color en cada puesto: 1° Gris, 2° Fucsia, 3° Cian
  const COLOR_ORDER = {
    gris: 1,
    fucsia: 2,
    cian: 3,
  };

  const DEPLOYMENT_CONFIG = {
    mode: 'LOCAL_PERSISTENT',
    apiBaseUrl: '/api/v1',
  };

  const USERS_CATALOG = [
    {
      id: 'usr-coord',
      username: 'coord.general',
      password: 'vise2026',
      nombre: 'Coordinador Operativo Central',
      rol: 'COORDINADOR',
      zona: 'TODAS',
    },
    {
      id: 'usr-suba',
      username: 'sup.suba',
      password: 'suba2026',
      nombre: 'Supervisor Operativo Suba',
      rol: 'SUPERVISOR',
      zona: 'SUBA',
    },
    {
      id: 'usr-tabio',
      username: 'sup.tabio',
      password: 'tabio2026',
      nombre: 'Supervisor Operativo Tabio',
      rol: 'SUPERVISOR',
      zona: 'TABIO',
    },
    {
      id: 'usr-nemocon',
      username: 'sup.nemocon',
      password: 'nemocon2026',
      nombre: 'Supervisor Nemocón - Suesca y CC',
      rol: 'SUPERVISOR',
      zona: 'NEMOCÓN - SUESCA Y CC',
    },
  ];

  const STANDARD_FRANJAS = ['06:00 - 18:00', '18:00 - 06:00', 'DESCANSO'];

  function sortColaboradoresByColor(colabs) {
    return [...colabs].sort((a, b) => {
      const orderA = COLOR_ORDER[a.color] || 99;
      const orderB = COLOR_ORDER[b.color] || 99;
      if (orderA !== orderB) return orderA - orderB;
      return (a.nombre || '').localeCompare(b.nombre || '');
    });
  }

  function authenticate(username, password) {
    const user = USERS_CATALOG.find(
      (u) => u.username.toLowerCase() === username.trim().toLowerCase() && u.password === password
    );
    if (!user) {
      throw new Error('Credenciales inválidas. Verifique usuario y contraseña.');
    }
    const sessionUser = {
      id: user.id,
      username: user.username,
      nombre: user.nombre,
      rol: user.rol,
      zona: user.zona,
    };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(sessionUser));
    return sessionUser;
  }

  function getCurrentUser() {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function logout() {
    sessionStorage.removeItem(SESSION_KEY);
  }

  function getDefaultData() {
    const today = new Date();
    const y = today.getFullYear();

    return {
      schemaVersion: '3.1',
      puestos: [],
      colaboradores: [],
      turnos: {},
      novedades: [],
    };
  }

  function load() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const def = getDefaultData();
      save(def);
      return def;
    }
    try {
      const parsed = JSON.parse(raw);
      if (!parsed.puestos || !parsed.colaboradores) {
        const def = getDefaultData();
        save(def);
        return def;
      }
      return parsed;
    } catch {
      const def = getDefaultData();
      save(def);
      return def;
    }
  }

  function save(data) {
    data.lastUpdated = new Date().toISOString();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  function exportBackupJSON() {
    const data = load();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Respaldo_VISE_${ColombiaHolidays.toISODate(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function importBackupJSON(jsonString) {
    const parsed = JSON.parse(jsonString);
    if (!Array.isArray(parsed.puestos) || !Array.isArray(parsed.colaboradores)) {
      throw new Error('El archivo de respaldo JSON no tiene una estructura válida.');
    }
    save(parsed);
  }

  function savePuesto({ id, zona, codigo, nombre, tipo }) {
    const data = load();
    if (!ZONAS.includes(zona)) {
      throw new Error('Debe seleccionar una zona operativa válida.');
    }
    const codeClean = codigo.trim();
    const dupCode = data.puestos.find((p) => p.codigo === codeClean && p.id !== id);
    if (dupCode) {
      throw new Error(`Ya existe otro puesto registrado con el código ${codeClean}.`);
    }

    if (id) {
      const idx = data.puestos.findIndex((p) => p.id === id);
      if (idx === -1) throw new Error('Puesto no encontrado para edición.');
      data.puestos[idx] = {
        ...data.puestos[idx],
        zona,
        codigo: codeClean,
        nombre: nombre.trim().toUpperCase(),
        tipo,
        franjas: [...STANDARD_FRANJAS],
      };
    } else {
      data.puestos.push({
        id: `puesto-${Date.now()}`,
        zona,
        codigo: codeClean,
        nombre: nombre.trim().toUpperCase(),
        tipo,
        franjas: [...STANDARD_FRANJAS],
      });
    }
    save(data);
  }

  function deletePuesto(puestoId) {
    const data = load();
    const hasActiveColabs = data.colaboradores.some(
      (c) => c.puestoId === puestoId && c.estado === 'ACTIVO'
    );
    if (hasActiveColabs) {
      throw new Error(
        'No se puede eliminar el puesto porque tiene colaboradores activos asignados. Reasígnelos o elimínelos primero.'
      );
    }
    data.puestos = data.puestos.filter((p) => p.id !== puestoId);
    delete data.turnos[puestoId];
    save(data);
  }

  function saveColaborador(payload) {
    const data = load();
    const ccClean = payload.cc.trim();

    const duplicateActive = data.colaboradores.find(
      (c) => c.cc === ccClean && c.id !== payload.id && c.estado === 'ACTIVO'
    );
    if (duplicateActive) {
      const puestoDup = data.puestos.find((p) => p.id === duplicateActive.puestoId);
      throw new Error(
        `Bloqueo Anti-Duplicidad: La CC ${ccClean} ya se encuentra activa en el puesto "${
          puestoDup ? puestoDup.nombre : duplicateActive.puestoId
        }".`
      );
    }

    const colorConflict = data.colaboradores.find(
      (c) =>
        c.puestoId === payload.puestoId &&
        c.color === payload.color &&
        c.id !== payload.id &&
        c.estado === 'ACTIVO'
    );
    if (colorConflict) {
      throw new Error(
        `El color "${payload.color.toUpperCase()}" ya está asignado a ${colorConflict.nombre} en este puesto (solo se permite repetir color tras registrar novedad de Retiro).`
      );
    }

    if (payload.id) {
      const idx = data.colaboradores.findIndex((c) => c.id === payload.id);
      if (idx !== -1) {
        data.colaboradores[idx] = {
          ...data.colaboradores[idx],
          cc: ccClean,
          nombre: payload.nombre.trim().toUpperCase(),
          cargo: payload.cargo.trim().toUpperCase(),
          puestoId: payload.puestoId,
          color: payload.color,
          fechaIngreso: payload.fechaIngreso || data.colaboradores[idx].fechaIngreso,
        };
      }
    } else {
      data.colaboradores.push({
        id: `col-${Date.now()}`,
        cc: ccClean,
        nombre: payload.nombre.trim().toUpperCase(),
        cargo: payload.cargo.trim().toUpperCase(),
        puestoId: payload.puestoId,
        color: payload.color,
        estado: 'ACTIVO',
        fechaIngreso: payload.fechaIngreso || ColombiaHolidays.toISODate(new Date()),
        fechaRetiro: null,
      });
    }

    save(data);
  }

  function deleteColaborador(id) {
    const data = load();
    data.colaboradores = data.colaboradores.filter((c) => c.id !== id);
    save(data);
  }

  /**
   * Intercambia la tripleta (color) y los turnos titulares asignados entre dos colaboradores de un mismo puesto.
   */
  function intercambiarTripletaColaboradores(colabIdA, colabIdB) {
    if (!colabIdA || !colabIdB || colabIdA === colabIdB) {
      throw new Error('Debe seleccionar dos colaboradores diferentes para intercambiar de tripleta.');
    }

    const data = load();
    const colA = data.colaboradores.find((c) => c.id === colabIdA);
    const colB = data.colaboradores.find((c) => c.id === colabIdB);

    if (!colA || !colB) {
      throw new Error('No se encontraron los colaboradores seleccionados.');
    }
    if (colA.puestoId !== colB.puestoId) {
      throw new Error('Ambos colaboradores deben pertenecer al mismo puesto para intercambiar de tripleta.');
    }
    if (colA.estado !== 'ACTIVO' || colB.estado !== 'ACTIVO') {
      throw new Error('Solo se puede intercambiar tripleta entre colaboradores activos.');
    }

    const colorA = colA.color;
    const colorB = colB.color;
    const ccA = colA.cc;
    const ccB = colB.cc;

    // 1. Intercambiar colores (tripletas) en la ficha de ambos colaboradores
    colA.color = colorB;
    colB.color = colorA;

    // 2. Intercambiar sus turnos TITULARES en la programación del puesto para mantener coherencia con su nueva tripleta
    const puestoTurnos = data.turnos?.[colA.puestoId];
    if (puestoTurnos) {
      Object.keys(puestoTurnos).forEach((isoDate) => {
        const daySlots = puestoTurnos[isoDate];
        if (!daySlots) return;
        STANDARD_FRANJAS.forEach((franja) => {
          const cell = daySlots[franja];
          if (!cell || cell.estado !== 'TITULAR') return;
          if (cell.cc === ccA) {
            cell.cc = ccB;
            cell.color = colB.color;
          } else if (cell.cc === ccB) {
            cell.cc = ccA;
            cell.color = colA.color;
          }
        });
      });
    }

    save(data);
    return { colA, colB };
  }

  /**
   * Si un colaborador realiza un turno ADICIONAL en isoDate, lo retira de la celda DESCANSO de esa misma fecha
   * dejándola en blanco limpio.
   */
  function limpiarDescansoPorAdicional(data, ccAdicional, isoDate) {
    if (!ccAdicional || !isoDate || !data.turnos) return false;
    let removed = false;
    Object.keys(data.turnos).forEach((pId) => {
      const cellDescanso = data.turnos[pId]?.[isoDate]?.['DESCANSO'];
      if (cellDescanso && cellDescanso.cc === ccAdicional) {
        data.turnos[pId][isoDate]['DESCANSO'] = {
          estado: 'VACIO',
          cc: '',
          color: 'blanco',
          horarioCustom: '',
          nota: 'Descanso retirado por cobertura de turno adicional',
        };
        removed = true;
      }
    });
    return removed;
  }

  /**
   * Registra la novedad, detecta el turno afectado en la programación del puesto
   * y vacía únicamente los turnos DIURNO o NOCTURNO (nunca DESCANSO).
   */
  function registrarNovedad({ cc, tipo, turnoManual, fechaInicio, fechaFin, observacion }) {
    const data = load();
    const colab = data.colaboradores.find((c) => c.cc === cc.trim());
    if (!colab) {
      throw new Error(`No existe ningún colaborador registrado con la CC ${cc}.`);
    }

    const finEfectiva = fechaFin && fechaFin >= fechaInicio ? fechaFin : fechaInicio;
    const obsClean = (observacion || '').trim();

    const rangoFechas = ColombiaHolidays.getDateRangeISOs(fechaInicio, finEfectiva);
    const franjasLaborales = ['06:00 - 18:00', '18:00 - 06:00'];
    const turnosDetectados = new Set();

    rangoFechas.forEach((iso) => {
      const daySlots = data.turnos?.[colab.puestoId]?.[iso];
      if (!daySlots) return;
      franjasLaborales.forEach((franja) => {
        const cell = daySlots[franja];
        if (cell && cell.cc === colab.cc) {
          const labelTurno = cell.horarioCustom
            ? `${franja} (${cell.horarioCustom})`
            : franja;
          turnosDetectados.add(labelTurno);

          daySlots[franja] = {
            estado: 'VACIO',
            cc: '',
            color: 'vacio',
            horarioCustom: '',
            nota: `Vacante por ${tipo}`,
          };
        }
      });
    });

    const turnoFinal =
      turnoManual && turnoManual !== 'AUTO'
        ? turnoManual
        : turnosDetectados.size > 0
        ? Array.from(turnosDetectados).join(' / ')
        : 'Sin turno laboral asignado';

    const nuevaNovedad = {
      id: `nov-${Date.now()}`,
      cc: colab.cc,
      nombre: colab.nombre,
      puestoId: colab.puestoId,
      color: colab.color,
      turno: turnoFinal,
      tipo,
      fechaInicio,
      fechaFin: finEfectiva,
      observacion: obsClean,
    };

    data.novedades.push(nuevaNovedad);

    if (tipo === 'Retiro') {
      colab.estado = 'RETIRADO';
      colab.fechaRetiro = fechaInicio;
    }

    save(data);
    return { novedad: nuevaNovedad, colaborador: colab };
  }

  function eliminarNovedad(id) {
    const data = load();
    data.novedades = data.novedades.filter((n) => n.id !== id);
    save(data);
  }

  return {
    ZONAS,
    COLOR_ORDER,
    DEPLOYMENT_CONFIG,
    STANDARD_FRANJAS,
    sortColaboradoresByColor,
    authenticate,
    getCurrentUser,
    logout,
    load,
    save,
    exportBackupJSON,
    importBackupJSON,
    savePuesto,
    deletePuesto,
    saveColaborador,
    deleteColaborador,
    intercambiarTripletaColaboradores,
    limpiarDescansoPorAdicional,
    registrarNovedad,
    eliminarNovedad,
  };
})();