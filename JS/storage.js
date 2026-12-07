/**
 * Capa de Almacenamiento, Autenticación RBAC, Reglas Anti-Cruce y Gestión de Novedades
 */
const ViseStorage = (() => {
  const STORAGE_KEY = 'vise_programacion_operativa_db_v3';
  const SESSION_KEY = 'vise_programacion_session_v1';

  const ZONAS = ['SUBA', 'TABIO', 'NEMOCÓN - SUESCA Y CC'];
  const STANDARD_FRANJAS = ['06:00 - 18:00', '18:00 - 06:00', 'DESCANSO'];
  const COLOR_ORDER = { gris: 1, fucsia: 2, cian: 3 };

  const USERS_CATALOG = [
    {
      username: 'coord.general',
      password: 'vise2026',
      nombre: 'Coordinación Operativa Central',
      rol: 'COORDINADOR',
      zona: 'TODAS',
    },
    {
      username: 'sup.suba',
      password: 'suba2026',
      nombre: 'Supervisor Zona Suba',
      rol: 'SUPERVISOR',
      zona: 'SUBA',
    },
    {
      username: 'sup.tabio',
      password: 'tabio2026',
      nombre: 'Supervisor Zona Tabio',
      rol: 'SUPERVISOR',
      zona: 'TABIO',
    },
    {
      username: 'sup.nemocon',
      password: 'nemocon2026',
      nombre: 'Supervisor Zona Nemocón - Suesca y CC',
      rol: 'SUPERVISOR',
      zona: 'NEMOCÓN - SUESCA Y CC',
    },
  ];

  function getDefaultData() {
    return {
      schemaVersion: '3.2',
      puestos: [],
      colaboradores: [],
      turnos: {},
      novedades: [],
    };
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const init = getDefaultData();
        saveData(init);
        return init;
      }
      const parsed = JSON.parse(raw);
      return {
        schemaVersion: parsed.schemaVersion || '3.2',
        puestos: Array.isArray(parsed.puestos) ? parsed.puestos : [],
        colaboradores: Array.isArray(parsed.colaboradores) ? parsed.colaboradores : [],
        turnos: parsed.turnos || {},
        novedades: Array.isArray(parsed.novedades) ? parsed.novedades : [],
      };
    } catch (e) {
      console.error('Error leyendo storage:', e);
      return getDefaultData();
    }
  }

  function saveData(data) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  function login(username, password) {
    const u = (username || '').trim().toLowerCase();
    const p = (password || '').trim();
    const found = USERS_CATALOG.find(
      (acc) => acc.username.toLowerCase() === u && acc.password === p
    );
    if (!found) {
      throw new Error('Usuario o contraseña incorrectos.');
    }
    const session = {
      username: found.username,
      nombre: found.nombre,
      rol: found.rol,
      zona: found.zona,
    };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  }

  function getSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function logout() {
    sessionStorage.removeItem(SESSION_KEY);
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

    if (id) {
      const idx = data.puestos.findIndex((p) => p.id === id);
      if (idx === -1) throw new Error('Puesto no encontrado.');
      data.puestos[idx] = {
        ...data.puestos[idx],
        zona: cleanZona,
        codigo: cleanCodigo,
        nombre: cleanNombre,
        tipo,
        franjas: [...STANDARD_FRANJAS],
      };
    } else {
      const newPuesto = {
        id: 'puesto-' + Date.now(),
        zona: cleanZona,
        codigo: cleanCodigo,
        nombre: cleanNombre,
        tipo,
        franjas: [...STANDARD_FRANJAS],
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

  // CRUD COLABORADORES
  function addColaborador({ cc, nombre, cargo, puestoId, color, fechaIngreso }) {
    const data = loadData();
    const cleanCC = (cc || '').trim();
    const cleanNombre = (nombre || '').trim();

    if (!cleanCC || !cleanNombre || !puestoId) {
      throw new Error('Cédula, nombre y puesto son obligatorios.');
    }

    const duplicadoActivo = data.colaboradores.find(
      (c) => c.cc === cleanCC && c.estado === 'ACTIVO'
    );
    if (duplicadoActivo) {
      const p = data.puestos.find((x) => x.id === duplicadoActivo.puestoId);
      throw new Error(
        `Bloqueo anti-cruce: La cédula ${cleanCC} ya está activa en el puesto "${p ? p.nombre : duplicadoActivo.puestoId}".`
      );
    }

    const nuevo = {
      id: 'col-' + Date.now(),
      cc: cleanCC,
      nombre: cleanNombre,
      cargo: cargo || 'Vigilante',
      puestoId,
      color: color || 'gris',
      estado: 'ACTIVO',
      fechaIngreso: fechaIngreso || '',
      fechaRetiro: '',
    };

    data.colaboradores.push(nuevo);
    saveData(data);
    return data;
  }

  function deleteColaborador(id) {
    const data = loadData();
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

    // Intercambiar sus asignaciones titulares vigentes en la malla de ese puesto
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
        if (c.estado === 'TITULAR' || c.estado === 'ADICIONAL') return c.cc === cc;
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
  }) {
    const data = loadData();
    if (!data.turnos[puestoId]) data.turnos[puestoId] = {};
    if (!data.turnos[puestoId][dateIso]) data.turnos[puestoId][dateIso] = {};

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
      const colab = data.colaboradores.find((c) => c.cc === cc);
      data.turnos[puestoId][dateIso][franja] = {
        estado: 'TITULAR',
        cc: (cc || '').trim(),
        color: colab ? colab.color : 'gris',
        horarioCustom: horarioCustom || '',
        nota: nota || '',
      };
    }

    saveData(data);
    return data;
  }

  // Helper interno para limpiar celdas afectadas por una novedad
  function applyNovedadToTurnos(data, nov) {
    let cur = nov.fechaInicio;
    let turnoDetectado = nov.turno && nov.turno !== 'AUTO' ? nov.turno : null;

    while (cur <= nov.fechaFin) {
      const daySlots = data.turnos?.[nov.puestoId]?.[cur];
      if (daySlots) {
        const franjasALimpiar =
          nov.turno && nov.turno !== 'AUTO' && nov.turno !== 'Según malla'
            ? [nov.turno]
            : ['06:00 - 18:00', '18:00 - 06:00'];

        franjasALimpiar.forEach((f) => {
          const cell = daySlots[f];
          if (cell && cell.cc === nov.cc) {
            if (!turnoDetectado) turnoDetectado = f;
            daySlots[f] = { estado: 'VACIO' };
          }
        });
      }
      cur = ColombiaHolidays.addDaysIso(cur, 1);
    }

    nov.turno = turnoDetectado || 'Según malla';
  }

  // Helper interno para restaurar celdas antes de editar o borrar una novedad
  function revertNovedadFromTurnos(data, nov) {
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
          if (cell && cell.estado === 'VACIO') {
            daySlots[f] = {
              estado: 'TITULAR',
              cc: nov.cc,
              color: nov.color || 'gris',
            };
          }
        });
      }
      cur = ColombiaHolidays.addDaysIso(cur, 1);
    }
  }

  function registrarNovedad({ cc, tipo, turnoManual, fechaInicio, fechaFin, observacion }) {
    const data = loadData();
    const colab = data.colaboradores.find((c) => c.cc === cc && c.estado === 'ACTIVO')
      || data.colaboradores.find((c) => c.cc === cc);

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
            schemaVersion: parsed.schemaVersion || '3.2',
            puestos: parsed.puestos,
            colaboradores: parsed.colaboradores,
            turnos: parsed.turnos || {},
            novedades: Array.isArray(parsed.novedades) ? parsed.novedades : [],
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
    loadData,
    saveData,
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
    exportBackupJSON,
    importBackupJSON,
  };
})();
