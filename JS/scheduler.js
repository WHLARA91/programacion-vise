/**
 * Motor Algorítmico de Rotación de Turnos, Continuidad y Validaciones Operativas
 */
const ViseScheduler = (() => {
  const CICLO_2X2X2 = [
    '06:00 - 18:00',
    '06:00 - 18:00',
    '18:00 - 06:00',
    '18:00 - 06:00',
    'DESCANSO',
    'DESCANSO',
  ];

  const CICLO_5X2 = [
    '06:00 - 18:00',
    '06:00 - 18:00',
    '06:00 - 18:00',
    '06:00 - 18:00',
    '06:00 - 18:00',
    'DESCANSO',
    'DESCANSO',
  ];

  function isNoConvencional(tipo) {
    return tipo === 'NO_CONVENCIONAL_12H' || tipo === 'NO_CONVENCIONAL_CUSTOM';
  }

  function shiftISODate(isoDate, deltaDays) {
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d + deltaDays);
    return ColombiaHolidays.toISODate(dt);
  }

  function getPreviousQuincenaInfo(year, month, quincena) {
    if (quincena === 2) {
      return { year, month, quincena: 1 };
    }
    if (month === 0) {
      return { year: year - 1, month: 11, quincena: 2 };
    }
    return { year, month: month - 1, quincena: 2 };
  }

  /**
   * Calcula el punto de partida en el ciclo para cada colaborador activo
   * basándose en el cierre de la quincena inmediatamente anterior.
   */
  function calcularContinuidadCicloAnterior(data, puestoId, year, month, quincena, ciclo) {
    const prev = getPreviousQuincenaInfo(year, month, quincena);
    const prevDates = ColombiaHolidays.getQuincenaDates(prev.year, prev.month, prev.quincena);
    if (!prevDates || prevDates.length === 0) {
      return { found: false, offsets: {} };
    }

    const puestoTurnos = data.turnos?.[puestoId];
    if (!puestoTurnos) {
      return { found: false, offsets: {} };
    }

    const colabs = ViseStorage.sortColaboradoresByColor(
      data.colaboradores.filter((c) => c.puestoId === puestoId && c.estado === 'ACTIVO')
    );

    const offsets = {};
    let matchedAny = false;

    const findFranjaTitularOnDate = (iso, cc) => {
      const slots = puestoTurnos[iso];
      if (!slots) return null;
      for (const f of ViseStorage.STANDARD_FRANJAS) {
        const cell = slots[f];
        if (cell && cell.cc === cc && cell.estado === 'TITULAR') {
          return f;
        }
      }
      return null;
    };

    colabs.forEach((colab, idx) => {
      let foundIdx = -1;
      let lastFranja = null;

      for (let i = prevDates.length - 1; i >= 0; i--) {
        const f = findFranjaTitularOnDate(prevDates[i].iso, colab.cc);
        if (f) {
          foundIdx = i;
          lastFranja = f;
          break;
        }
      }

      if (foundIdx === -1 || !lastFranja) {
        offsets[colab.id] = ciclo === '2x2x2' ? (idx * 2) % 6 : (idx * 2) % 7;
        return;
      }

      matchedAny = true;
      const daysToStartOfNewQuincena = prevDates.length - foundIdx;
      const prevFranja =
        foundIdx > 0 ? findFranjaTitularOnDate(prevDates[foundIdx - 1].iso, colab.cc) : null;

      if (ciclo === '2x2x2') {
        const isSecondDay = prevFranja === lastFranja;
        const posAtFound =
          lastFranja === '06:00 - 18:00'
            ? isSecondDay ? 1 : 0
            : lastFranja === '18:00 - 06:00'
            ? isSecondDay ? 3 : 2
            : isSecondDay ? 5 : 4;

        offsets[colab.id] = (posAtFound + daysToStartOfNewQuincena) % 6;
      } else {
        // Ciclo 5x2
        if (lastFranja === 'DESCANSO') {
          const isSecondRest = prevFranja === 'DESCANSO';
          const posAtFound = isSecondRest ? 6 : 5;
          offsets[colab.id] = (posAtFound + daysToStartOfNewQuincena) % 7;
        } else {
          let streak = 1;
          for (let j = foundIdx - 1; j >= 0; j--) {
            if (findFranjaTitularOnDate(prevDates[j].iso, colab.cc) === '06:00 - 18:00') {
              streak++;
            } else {
              break;
            }
          }
          const posAtFound = Math.min(streak - 1, 4);
          offsets[colab.id] = (posAtFound + daysToStartOfNewQuincena) % 7;
        }
      }
    });

    return { found: matchedAny, offsets };
  }
  
  /**
   * Genera la programación automática para puestos regulares (2x2x2 o 5x2).
   */
  function generarProgramacionAutomatica(
    puestoId,
    year,
    month,
    quincena,
    ciclo,
    startOffsetsMap = {},
    usarContinuidad = false
  ) {
    const data = ViseStorage.load();
    const puesto = data.puestos.find((p) => p.id === puestoId);
    if (!puesto) throw new Error('Puesto no encontrado.');
    if (isNoConvencional(puesto.tipo)) {
      throw new Error('Este puesto es de Programación No Convencional y se gestiona de forma manual.');
    }

    const colabs = ViseStorage.sortColaboradoresByColor(
      data.colaboradores.filter((c) => c.puestoId === puestoId && c.estado === 'ACTIVO')
    );
    if (colabs.length === 0) {
      throw new Error('El puesto seleccionado no tiene colaboradores activos asignados.');
    }

    const pattern = ciclo === '5x2' ? CICLO_5X2 : CICLO_2X2X2;
    const dates = ColombiaHolidays.getQuincenaDates(year, month, quincena);

    let effectiveOffsets = { ...startOffsetsMap };
    if (usarContinuidad) {
      const cont = calcularContinuidadCicloAnterior(data, puestoId, year, month, quincena, ciclo);
      if (!cont.found) {
        throw new Error(
          'No se encontró programación en la quincena anterior para continuar la secuencia. Seleccione la Opción 2 (Definir inicio manual).'
        );
      }
      effectiveOffsets = cont.offsets;
    }

    if (!data.turnos[puestoId]) data.turnos[puestoId] = {};

    dates.forEach((dObj, dayIdx) => {
      data.turnos[puestoId][dObj.iso] = {
        '06:00 - 18:00': { estado: 'VACIO', cc: '', color: 'vacio', horarioCustom: '', nota: '' },
        '18:00 - 06:00': { estado: 'VACIO', cc: '', color: 'vacio', horarioCustom: '', nota: '' },
        DESCANSO: { estado: 'VACIO', cc: '', color: 'blanco', horarioCustom: '', nota: '' },
      };

      colabs.forEach((colab, colIdx) => {
        const novActiva = data.novedades.find(
          (n) => n.cc === colab.cc && dObj.iso >= n.fechaInicio && dObj.iso <= n.fechaFin
        );

        const baseOffset =
          effectiveOffsets[colab.id] !== undefined
            ? Number(effectiveOffsets[colab.id])
            : (colIdx * 2) % pattern.length;

        const franjaAsignada = pattern[(dayIdx + baseOffset) % pattern.length];

        if (novActiva && franjaAsignada !== 'DESCANSO') {
          return;
        }

        const slotActual = data.turnos[puestoId][dObj.iso][franjaAsignada];
        if (slotActual && slotActual.estado === 'VACIO') {
          data.turnos[puestoId][dObj.iso][franjaAsignada] = {
            estado: 'TITULAR',
            cc: colab.cc,
            color: colab.color,
            horarioCustom: '',
            nota: '',
          };
        }
      });
    });

    ViseStorage.save(data);
  }

  /**
   * Asigna un turno manual en puestos de Programación No Convencional.
   */
  function asignarTurnoNoConvencional({ puestoId, isoDate, filaMalla, cc, horaInicio, horaFin }) {
    const data = ViseStorage.load();
    const puesto = data.puestos.find((p) => p.id === puestoId);
    if (!puesto) throw new Error('Puesto no encontrado.');

    if (!data.turnos[puestoId]) data.turnos[puestoId] = {};
    if (!data.turnos[puestoId][isoDate]) {
      data.turnos[puestoId][isoDate] = {
        '06:00 - 18:00': { estado: 'VACIO', cc: '', color: 'blanco', horarioCustom: '', nota: '' },
        '18:00 - 06:00': { estado: 'VACIO', cc: '', color: 'blanco', horarioCustom: '', nota: '' },
        DESCANSO: { estado: 'VACIO', cc: '', color: 'blanco', horarioCustom: '', nota: '' },
      };
    }

    if (!cc) {
      data.turnos[puestoId][isoDate][filaMalla] = {
        estado: 'VACIO',
        cc: '',
        color: 'blanco',
        horarioCustom: '',
        nota: '',
      };
      ViseStorage.save(data);
      return;
    }

    const colab = data.colaboradores.find((c) => c.cc === cc);
    if (!colab) throw new Error('Colaborador no encontrado.');

    let horarioCustom = '';
    if (puesto.tipo === 'NO_CONVENCIONAL_CUSTOM' && filaMalla !== 'DESCANSO') {
      if (!horaInicio || !horaFin) {
        throw new Error('Debe indicar la hora de inicio y finalización para este puesto no convencional.');
      }
      horarioCustom = `${horaInicio} - ${horaFin}`;
    }

    const esTitularPuesto = colab.puestoId === puestoId;
    const estado = filaMalla === 'DESCANSO' ? 'TITULAR' : esTitularPuesto ? 'TITULAR' : 'ADICIONAL';

    data.turnos[puestoId][isoDate][filaMalla] = {
      estado,
      cc: colab.cc,
      color: estado === 'ADICIONAL' ? 'adicional' : colab.color,
      horarioCustom,
      nota: estado === 'ADICIONAL' ? 'Cobertura no convencional' : '',
    };

    if (estado === 'ADICIONAL') {
      ViseStorage.limpiarDescansoPorAdicional(data, colab.cc, isoDate);
    }

    ViseStorage.save(data);
  }

  /**
   * Verifica si asignar un turno ADICIONAL al colaborador `cc` en `isoDate` y `franja`
   * queda continuo (empalmado sin descanso) o superpuesto con otro turno laboral del mismo colaborador.
   */
  function verificarContinuidadAdicional(data, cc, isoDate, franja) {
    if (!cc || !isoDate || franja === 'DESCANSO') return [];

    const prevIso = shiftISODate(isoDate, -1);
    const nextIso = shiftISODate(isoDate, 1);
    const conflictos = [];
    const franjasLaborales = ['06:00 - 18:00', '18:00 - 06:00'];

    const checkSlot = (checkIso, checkFranja, motivo) => {
      data.puestos.forEach((puesto) => {
        const cell = data.turnos?.[puesto.id]?.[checkIso]?.[checkFranja];
        if (!cell) return;
        if (cell.estado === 'VACIO' || cell.estado === 'NO_PRESTADO') return;

        const matchesCC =
          cell.cc === cc || (cell.estado === 'DISPONIBLE' && cell.dispCC === cc);
        if (matchesCC) {
          conflictos.push({
            puestoNombre: puesto.nombre,
            fechaFormatted: ColombiaHolidays.formatDDMMYYYY(checkIso),
            franja: checkFranja,
            estado: cell.estado,
            motivo,
          });
        }
      });
    };

    if (franja === '06:00 - 18:00') {
      // 1. Termina noche ayer a las 06:00 AM y empalma hoy a las 06:00 AM
      checkSlot(
        prevIso,
        '18:00 - 06:00',
        'empalma directamente al salir del turno nocturno (18:00 - 06:00) del día anterior'
      );
      // 2. Trabaja día hoy hasta las 18:00 PM y empalma hoy a las 18:00 PM con turno noche
      checkSlot(
        isoDate,
        '18:00 - 06:00',
        'empalma directamente con su turno nocturno (18:00 - 06:00) de este mismo día'
      );
      // 3. Ya tiene otro turno en la misma franja hoy
      checkSlot(
        isoDate,
        '06:00 - 18:00',
        'ya tiene asignado otro turno diurno (06:00 - 18:00) en esta misma fecha'
      );
    } else if (franja === '18:00 - 06:00') {
      // 1. Trabaja día hoy (06:00 - 18:00) y empalma hoy a las 18:00 PM con este adicional nocturno
      checkSlot(
        isoDate,
        '06:00 - 18:00',
        'empalma directamente al salir de su turno diurno (06:00 - 18:00) de este mismo día'
      );
      // 2. Termina este adicional nocturno mañana a las 06:00 AM y empalma mañana con turno diurno
      checkSlot(
        nextIso,
        '06:00 - 18:00',
        'empalma directamente con su turno diurno (06:00 - 18:00) del día siguiente'
      );
      // 3. Ya tiene otro turno nocturno en la misma fecha
      checkSlot(
        isoDate,
        '18:00 - 06:00',
        'ya tiene asignado otro turno nocturno (18:00 - 06:00) en esta misma fecha'
      );
    }

    // Evitar duplicados exactos
    const seen = new Set();
    return conflictos.filter((c) => {
      const key = `${c.puestoNombre}-${c.fechaFormatted}-${c.franja}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  /**
   * Detecta turnos vacíos únicamente en puestos regulares y en franjas laborales (excluye DESCANSO).
   */
  function detectarTurnosVacios(data, dates, zonaFilter = null) {
    const vacios = [];
    const franjasLaborales = ['06:00 - 18:00', '18:00 - 06:00'];

    data.puestos
      .filter((p) => (!zonaFilter || p.zona === zonaFilter) && !isNoConvencional(p.tipo))
      .forEach((puesto) => {
        dates.forEach((dObj) => {
          const daySlots = data.turnos?.[puesto.id]?.[dObj.iso];
          if (!daySlots) return;
          franjasLaborales.forEach((franja) => {
            const cell = daySlots[franja];
            if (!cell || cell.estado === 'VACIO') {
              vacios.push({
                puesto: puesto.nombre,
                fecha: dObj.formatted,
                franja,
              });
            }
          });
        });
      });

    return vacios;
  }

  /**
   * Obtiene el personal en servicio activo para el turno en curso.
   */
  function getPersonalEnServicioActual(data, fallbackIso, zonaFilter = null) {
    const now = new Date();
    const hour = now.getHours();
    const todayIso = ColombiaHolidays.toISODate(now);

    let evalDate = todayIso;
    let franjaActual = '06:00 - 18:00';
    let isAfterMidnightNightShift = false;

    if (hour >= 0 && hour < 6) {
      evalDate = shiftISODate(todayIso, -1);
      franjaActual = '18:00 - 06:00';
      isAfterMidnightNightShift = true;
    } else if (hour >= 18) {
      evalDate = todayIso;
      franjaActual = '18:00 - 06:00';
    }

    const hasScheduleForEvalDate = data.puestos
      .filter((p) => !zonaFilter || p.zona === zonaFilter)
      .some((p) => Boolean(data.turnos?.[p.id]?.[evalDate]));

    const targetIso = hasScheduleForEvalDate ? evalDate : fallbackIso;
    const activos = [];

    data.puestos
      .filter((p) => !zonaFilter || p.zona === zonaFilter)
      .forEach((puesto) => {
        const cell = data.turnos?.[puesto.id]?.[targetIso]?.[franjaActual];
        if (!cell) return;
        if (cell.estado === 'VACIO' || cell.estado === 'NO_PRESTADO') return;

        if (cell.estado === 'DISPONIBLE') {
          activos.push({
            puestoNombre: puesto.nombre,
            franja: cell.horarioCustom ? `${franjaActual} (${cell.horarioCustom})` : franjaActual,
            cc: cell.dispCC || 'DISPONIBLE',
            nombre: cell.dispNombre || 'CUBIERTO POR DISPONIBLE',
            estado: 'DISPONIBLE',
          });
        } else if (cell.cc) {
          const colab = data.colaboradores.find((c) => c.cc === cell.cc);
          activos.push({
            puestoNombre: puesto.nombre,
            franja: cell.horarioCustom ? `${franjaActual} (${cell.horarioCustom})` : franjaActual,
            cc: cell.cc,
            nombre: colab ? colab.nombre : 'COLABORADOR ASIGNADO',
            estado: cell.estado,
          });
        }
      });

    return {
      evalDate: targetIso,
      franjaActual,
      isAfterMidnightNightShift,
      isOperationalMatch: hasScheduleForEvalDate,
      activos,
    };
  }

  return {
    isNoConvencional,
    calcularContinuidadCicloAnterior,
    generarProgramacionAutomatica,
    asignarTurnoNoConvencional,
    verificarContinuidadAdicional,
    detectarTurnosVacios,
    getPersonalEnServicioActual,
  };
})();
