/**
 * Módulo de Reportería Operativa y Exportación (Excel .xlsx con formato corporativo y PDF completo)
 */
const ViseReports = (() => {
  const MONTH_NAMES = [
    'ENERO',
    'FEBRERO',
    'MARZO',
    'ABRIL',
    'MAYO',
    'JUNIO',
    'JULIO',
    'AGOSTO',
    'SEPTIEMBRE',
    'OCTUBRE',
    'NOVIEMBRE',
    'DICIEMBRE',
  ];

  // Negro carbón suave: contrasta con el gris del colaborador (#9CA3AF) y resalta fuente blanca/roja
  const HEADER_DARK_BG = '262626';
  const HOLIDAY_RED_FONT = 'FF4444';

  const BORDER_THIN = {
    top: { style: 'thin', color: { rgb: '000000' } },
    bottom: { style: 'thin', color: { rgb: '000000' } },
    left: { style: 'thin', color: { rgb: '000000' } },
    right: { style: 'thin', color: { rgb: '000000' } },
  };

  function makeStyledCell(
    value,
    bgRgb = 'FFFFFF',
    fontRgb = '000000',
    bold = false,
    align = 'center',
    withBorder = true
  ) {
    const cell = {
      v: value,
      t: 's',
      s: {
        fill: { patternType: 'solid', fgColor: { rgb: bgRgb } },
        font: { name: 'Calibri', sz: 10, bold, color: { rgb: fontRgb } },
        alignment: { horizontal: align, vertical: 'center', wrapText: true },
      },
    };
    if (withBorder) {
      cell.s.border = BORDER_THIN;
    }
    return cell;
  }

  function makeBlankRow(totalCols) {
    return new Array(totalCols)
      .fill(null)
      .map(() => makeStyledCell('', 'FFFFFF', '000000', false, 'center', false));
  }

  function buildMergedRow(
    totalCols,
    mergeStart,
    mergeEnd,
    text,
    bgRgb,
    fontRgb,
    bold = true,
    align = 'center',
    borderAtCol1 = false
  ) {
    return new Array(totalCols).fill(null).map((_, idx) => {
      if (idx >= mergeStart && idx <= mergeEnd) {
        return makeStyledCell(idx === mergeStart ? text : '', bgRgb, fontRgb, bold, align, true);
      }
      if (idx === 1 && borderAtCol1) {
        return makeStyledCell('', 'FFFFFF', '000000', false, 'center', true);
      }
      return makeStyledCell('', 'FFFFFF', '000000', false, 'center', false);
    });
  }

  function getColorHex(colorName) {
    if (colorName === 'cian') return '67E8F9';
    if (colorName === 'fucsia') return 'F0ABFC';
    if (colorName === 'amber') return 'FDE68A';
    if (colorName === 'teal') return '99F6E4';
    if (colorName === 'indigo') return 'C7D2FE';
    return '9CA3AF';
  }

  function getConsolidadosQuincena(data, dates, zonaFilter = null) {
    const adicionales = [];
    const noPrestados = [];
    const startIso = dates[0].iso;
    const endIso = dates[dates.length - 1].iso;

    data.puestos
      .filter((p) => !zonaFilter || p.zona === zonaFilter)
      .forEach((puesto) => {
        dates.forEach((dObj) => {
          const daySlots = data.turnos?.[puesto.id]?.[dObj.iso];
          if (!daySlots) return;

          Object.entries(daySlots).forEach(([franja, cell]) => {
            if (cell.estado === 'ADICIONAL') {
              const colab = data.colaboradores.find((c) => c.cc === cell.cc);
              adicionales.push({
                id: null,
                esManual: false,
                fecha: dObj.formatted,
                fechaIso: dObj.iso,
                puesto: puesto.nombre,
                franja: cell.horarioCustom ? `${franja} (${cell.horarioCustom})` : franja,
                cc: cell.cc,
                nombre: colab ? colab.nombre : 'COLABORADOR DEL CONTRATO',
                nota: cell.nota || 'Turno adicional',
              });
            } else if (cell.estado === 'NO_PRESTADO') {
              const colab = data.colaboradores.find((c) => c.cc === cell.cc);
              noPrestados.push({
                fecha: dObj.formatted,
                puesto: puesto.nombre,
                franja: cell.horarioCustom ? `${franja} (${cell.horarioCustom})` : franja,
                cc: cell.cc || 'SIN ASIGNAR',
                nombre: colab ? colab.nombre : 'TURNO DESCUBIERTO',
                nota: cell.nota || 'Servicio no prestado',
              });
            }
          });
        });
      });

    // Incluir adicionales manuales (otras zonas o contratos) registrados en la quincena
    const manuales = Array.isArray(data.adicionalesManuales) ? data.adicionalesManuales : [];
    manuales.forEach((m) => {
      if (
        m.fecha >= startIso &&
        m.fecha <= endIso &&
        (!zonaFilter || m.zona === zonaFilter || m.zona === 'TODAS')
      ) {
        adicionales.push({
          id: m.id,
          esManual: true,
          fecha: ColombiaHolidays.formatDDMMYYYY(m.fecha),
          fechaIso: m.fecha,
          puesto: `${m.puesto} (MANUAL)`,
          franja: m.franja,
          cc: m.cc,
          nombre: m.nombre,
          nota: m.nota || 'Adicional manual',
        });
      }
    });

    adicionales.sort((a, b) => a.fechaIso.localeCompare(b.fechaIso));
    return { adicionales, noPrestados };
  }

  /**
   * Exporta la programación de la zona a Excel (.xlsx):
   */
  function exportarQuincenaExcel(data, year, month, quincena, zonaFilter) {
    const dates = ColombiaHolidays.getQuincenaDates(year, month, quincena);
    const numDays = dates.length;
    const COL_OFFSET = 1; // Columna A vacía a la izquierda
    const sub1Start = COL_OFFSET; // Columna B (índice 1)
    const sub1End = sub1Start + 6; // Columna H (índice 7)
    const sub2Start = sub1End + 2; // Columna J (índice 9) -> deja Columna I (índice 8) libre
    const sub2End = sub2Start + 6; // Columna P (índice 15)
    const totalCols = Math.max(COL_OFFSET + numDays + 1, sub2End + 1);
    const startIso = dates[0].iso;
    const endIso = dates[numDays - 1].iso;

    const wb = XLSX.utils.book_new();
    const puestosZona = data.puestos.filter((p) => !zonaFilter || p.zona === zonaFilter);

    const rowsProg = [];
    const mergesProg = [];
    const rowHeightsProg = [];

    // Fila 1 vacía superior para margen visual
    rowsProg.push(makeBlankRow(totalCols));
    rowHeightsProg[0] = { hpt: 15 };

    const tituloQuincena = `PROGRAMACION ${quincena === 1 ? 'PRIMERA' : 'SEGUNDA'} QUINCENA DE ${MONTH_NAMES[month]} ${year}`;

    puestosZona.forEach((puesto) => {
      const esBackup = puesto.tipo === 'BACKUP';
      const esNoConv = ViseScheduler.isNoConvencional(puesto.tipo);
      const franjasPuesto = esBackup
        ? ViseStorage.BACKUP_FRANJAS
        : ViseStorage.STANDARD_FRANJAS;

      const colabsPuesto = ViseStorage.sortColaboradoresByColor(
        data.colaboradores.filter((c) => {
          if (c.puestoId !== puesto.id) return false;
          if (c.estado === 'ACTIVO') return true;
          return c.fechaRetiro && c.fechaRetiro >= startIso;
        })
      );

      const firstDayCol = COL_OFFSET + 1; // Columna C (índice 2)
      const lastDayCol = COL_OFFSET + numDays; // Columna Q para quincena de 15 días

      // Banner 1: Título Quincena combinado (C..Q)
      const rBanner1 = rowsProg.length;
      rowsProg.push(
        buildMergedRow(totalCols, firstDayCol, lastDayCol, tituloQuincena, 'B4C6E7', '000000', true, 'center', true)
      );
      mergesProg.push({ s: { r: rBanner1, c: firstDayCol }, e: { r: rBanner1, c: lastDayCol } });
      rowHeightsProg[rBanner1] = { hpt: 22 };

      // Banner 2: Esquema del puesto combinado (C..Q)
      const rBanner2 = rowsProg.length;
      const esquemaText = esBackup
        ? 'PUESTO BACKUP (APOYO Y COBERTURA DE NOVEDADES)'
        : esNoConv
        ? `PROGRAMACION NO CONVENCIONAL (${puesto.tipo === 'NO_CONVENCIONAL_12H' ? '12H' : 'HORARIO VARIABLE'})`
        : `24H ${puesto.tipo}`;
      rowsProg.push(
        buildMergedRow(totalCols, firstDayCol, lastDayCol, esquemaText, 'B4C6E7', '000000', true, 'center', true)
      );
      mergesProg.push({ s: { r: rBanner2, c: firstDayCol }, e: { r: rBanner2, c: lastDayCol } });
      rowHeightsProg[rBanner2] = { hpt: 20 };

      // Fila 3 del puesto: Nombre del puesto en Col B + Colaboradores titulares y CC con color en C..Q
      const rColabs = rowsProg.length;
      const rowColabs = makeBlankRow(totalCols);
      rowColabs[COL_OFFSET] = makeStyledCell(puesto.nombre, 'E2E8F0', '000000', true, 'center', true);

      if (colabsPuesto.length > 0) {
        const count = colabsPuesto.length;
        const baseSpan = Math.floor(numDays / count);
        const remainder = numDays % count;
        let currentCol = firstDayCol;

        colabsPuesto.forEach((colab, idx) => {
          const span = baseSpan + (idx < remainder ? 1 : 0);
          const segStart = currentCol;
          const segEnd = currentCol + span - 1;
          const ccBg = getColorHex(colab.color);

          if (span >= 2) {
            const nameEnd = segEnd - 1;
            for (let c = segStart; c <= nameEnd; c++) {
              rowColabs[c] = makeStyledCell(c === segStart ? colab.nombre : '', 'FFFFFF', '000000', true, 'center', true);
            }
            if (nameEnd > segStart) {
              mergesProg.push({ s: { r: rColabs, c: segStart }, e: { r: rColabs, c: nameEnd } });
            }
            rowColabs[segEnd] = makeStyledCell(colab.cc, ccBg, '000000', true, 'center', true);
          } else {
            rowColabs[segStart] = makeStyledCell(`${colab.nombre}\n${colab.cc}`, ccBg, '000000', true, 'center', true);
          }
          currentCol = segEnd + 1;
        });
      } else {
        for (let c = firstDayCol; c <= lastDayCol; c++) {
          rowColabs[c] = makeStyledCell(c === firstDayCol ? 'SIN PERSONAL TITULAR ASIGNADO' : '', 'FFFFFF', '475569', true, 'center', true);
        }
        mergesProg.push({ s: { r: rColabs, c: firstDayCol }, e: { r: rColabs, c: lastDayCol } });
      }
      rowsProg.push(rowColabs);
      rowHeightsProg[rColabs] = { hpt: 24 };

      // Fila 4 del puesto: CODIGO en Col B + Días de la semana
      const rDays = rowsProg.length;
      const rowDays = makeBlankRow(totalCols);
      rowDays[COL_OFFSET] = makeStyledCell(`CODIGO: ${puesto.codigo}`, 'F1F5F9', '000000', true, 'center', true);
      dates.forEach((d, idx) => {
        rowDays[firstDayCol + idx] = makeStyledCell(
          d.dayName.toLowerCase(),
          HEADER_DARK_BG,
          d.isRed ? HOLIDAY_RED_FONT : 'FFFFFF',
          true,
          'center',
          true
        );
      });
      rowsProg.push(rowDays);
      rowHeightsProg[rDays] = { hpt: 20 };

      // Fila 5 del puesto: HORARIO en Col B + Fechas DD/MM/YYYY
      const rDates = rowsProg.length;
      const rowDates = makeBlankRow(totalCols);
      rowDates[COL_OFFSET] = makeStyledCell('HORARIO', 'F1F5F9', '000000', true, 'center', true);
      dates.forEach((d, idx) => {
        rowDates[firstDayCol + idx] = makeStyledCell(
          d.formatted,
          HEADER_DARK_BG,
          d.isRed ? HOLIDAY_RED_FONT : 'FFFFFF',
          true,
          'center',
          true
        );
      });
      rowsProg.push(rowDates);
      rowHeightsProg[rDates] = { hpt: 20 };

      // Novedades del puesto en la quincena (para detectar si hay Inducción)
      const novedadesPuesto = data.novedades.filter(
        (n) => n.puestoId === puesto.id && n.fechaInicio <= endIso && n.fechaFin >= startIso
      );
      const novedadesInduccionPuesto = novedadesPuesto.filter((n) => n.tipo === 'Inducción');

      // Malla de franjas horarias (incluye OTRO para BACKUP e INDUCCIÓN debajo de DESCANSO si aplica)
      franjasPuesto.forEach((franja) => {
        const rShift = rowsProg.length;
        const rowShift = makeBlankRow(totalCols);
        rowShift[COL_OFFSET] = makeStyledCell(franja, 'F1F5F9', '000000', true, 'center', true);

        dates.forEach((dObj, idx) => {
          const cell = data.turnos?.[puesto.id]?.[dObj.iso]?.[franja];
          const targetCol = firstDayCol + idx;

          if (!cell || cell.estado === 'VACIO') {
            if (esNoConv || esBackup || franja === 'DESCANSO' || franja === 'OTRO') {
              rowShift[targetCol] = makeStyledCell('', 'FFFFFF', '000000', false, 'center', true);
            } else {
              rowShift[targetCol] = makeStyledCell('VACÍO', 'FFF1F2', 'BE123C', true, 'center', true);
            }
          } else if (cell.estado === 'DISPONIBLE') {
            const label = cell.dispCC ? `${cell.dispCC}` : 'DISPONIBLE';
            rowShift[targetCol] = makeStyledCell(label, 'FFFFFF', '000000', true, 'center', true);
          } else if (cell.estado === 'NO_PRESTADO') {
            rowShift[targetCol] = makeStyledCell('NO PRESTADO', 'DC2626', 'FFFFFF', true, 'center', true);
          } else if (cell.estado === 'ADICIONAL') {
            rowShift[targetCol] = makeStyledCell(`${cell.cc}`, 'BBF7D0', '14532D', true, 'center', true);
          } else if (cell.estado === 'BACKUP') {
            const bg = getColorHex(cell.color || 'amber');
            rowShift[targetCol] = makeStyledCell(`BACKUP\n${cell.cc}`, bg, '000000', true, 'center', true);
          } else {
            const bg = getColorHex(cell.color);
            if (esBackup) {
              const pLabel = cell.puestoCubiertoNombre || cell.nota || 'ASIGNADO';
              const text =
                franja === 'OTRO' && cell.horarioCustom ? `${pLabel}\n(${cell.horarioCustom})` : pLabel;
              rowShift[targetCol] = makeStyledCell(text, bg, '000000', true, 'center', true);
            } else {
              const text = cell.horarioCustom ? `${cell.cc}\n(${cell.horarioCustom})` : cell.cc;
              rowShift[targetCol] = makeStyledCell(text, bg, '000000', true, 'center', true);
            }
          }
        });
        rowsProg.push(rowShift);
        rowHeightsProg[rShift] = { hpt: 22 };

        // Si es DESCANSO y existen novedades de Inducción en este puesto, renderizar fila INDUCCIÓN debajo
        if (franja === 'DESCANSO' && novedadesInduccionPuesto.length > 0) {
          const rInd = rowsProg.length;
          const rowInd = makeBlankRow(totalCols);
          rowInd[COL_OFFSET] = makeStyledCell('INDUCCIÓN', 'E0F2FE', '0369A1', true, 'center', true);

          dates.forEach((dObj, idx) => {
            const targetCol = firstDayCol + idx;
            const novInd = novedadesInduccionPuesto.find(
              (n) => dObj.iso >= n.fechaInicio && dObj.iso <= n.fechaFin
            );
            if (!novInd) {
              rowInd[targetCol] = makeStyledCell('', 'FFFFFF', '000000', false, 'center', true);
            } else {
              const bg = getColorHex(novInd.color);
              rowInd[targetCol] = makeStyledCell(
                `${novInd.cc}\n(${novInd.turno})`,
                bg,
                '000000',
                true,
                'center',
                true
              );
            }
          });
          rowsProg.push(rowInd);
          rowHeightsProg[rInd] = { hpt: 24 };
        }
      });

      // Fila separadora
      const rSep = rowsProg.length;
      rowsProg.push(makeBlankRow(totalCols));
      rowHeightsProg[rSep] = { hpt: 12 };

      // ==================== SUBTABLAS INFERIORES EN PARALELO (IZQ: NOVEDADES | DER: COBERTURAS) ====================
      const rSubTitle = rowsProg.length;
      const rowSubTitle = makeBlankRow(totalCols);
      for (let c = sub1Start; c <= sub1End; c++) {
        rowSubTitle[c] = makeStyledCell(
          c === sub1Start ? 'NOVEDADES' : '',
          'FEF08A',
          '000000',
          true,
          'left',
          true
        );
      }
      for (let c = sub2Start; c <= sub2End; c++) {
        rowSubTitle[c] = makeStyledCell(
          c === sub2Start ? 'COLABORADORES QUE CUBRIERON LAS NOVEDADES' : '',
          'DCFCE7',
          '14532D',
          true,
          'left',
          true
        );
      }
      rowsProg.push(rowSubTitle);
      mergesProg.push({ s: { r: rSubTitle, c: sub1Start }, e: { r: rSubTitle, c: sub1End } });
      mergesProg.push({ s: { r: rSubTitle, c: sub2Start }, e: { r: rSubTitle, c: sub2End } });
      rowHeightsProg[rSubTitle] = { hpt: 20 };

      const rSubHead = rowsProg.length;
      const rowSubHead = makeBlankRow(totalCols);

      rowSubHead[sub1Start] = makeStyledCell('FECHA', 'FEF08A', '000000', true, 'center', true);
      rowSubHead[sub1Start + 1] = makeStyledCell('TURNO', 'FEF08A', '000000', true, 'center', true);
      rowSubHead[sub1Start + 2] = makeStyledCell('CEDULA', 'FEF08A', '000000', true, 'center', true);
      rowSubHead[sub1Start + 3] = makeStyledCell('NOMBRE Y APELLIDOS', 'FEF08A', '000000', true, 'center', true);
      rowSubHead[sub1Start + 4] = makeStyledCell('', 'FEF08A', '000000', true, 'center', true);
      rowSubHead[sub1Start + 5] = makeStyledCell('NOVEDAD', 'FEF08A', '000000', true, 'center', true);
      rowSubHead[sub1Start + 6] = makeStyledCell('', 'FEF08A', '000000', true, 'center', true);

      rowSubHead[sub2Start] = makeStyledCell('FECHA', 'DCFCE7', '14532D', true, 'center', true);
      rowSubHead[sub2Start + 1] = makeStyledCell('TURNO', 'DCFCE7', '14532D', true, 'center', true);
      rowSubHead[sub2Start + 2] = makeStyledCell('CEDULA', 'DCFCE7', '14532D', true, 'center', true);
      rowSubHead[sub2Start + 3] = makeStyledCell('NOMBRE Y APELLIDOS', 'DCFCE7', '14532D', true, 'center', true);
      rowSubHead[sub2Start + 4] = makeStyledCell('', 'DCFCE7', '14532D', true, 'center', true);
      rowSubHead[sub2Start + 5] = makeStyledCell('NOVEDAD / COBERTURA', 'DCFCE7', '14532D', true, 'center', true);
      rowSubHead[sub2Start + 6] = makeStyledCell('', 'DCFCE7', '14532D', true, 'center', true);

      rowsProg.push(rowSubHead);
      mergesProg.push({ s: { r: rSubHead, c: sub1Start + 3 }, e: { r: rSubHead, c: sub1Start + 4 } });
      mergesProg.push({ s: { r: rSubHead, c: sub1Start + 5 }, e: { r: rSubHead, c: sub1Start + 6 } });
      mergesProg.push({ s: { r: rSubHead, c: sub2Start + 3 }, e: { r: rSubHead, c: sub2Start + 4 } });
      mergesProg.push({ s: { r: rSubHead, c: sub2Start + 5 }, e: { r: rSubHead, c: sub2Start + 6 } });
      rowHeightsProg[rSubHead] = { hpt: 20 };

      const coberturas = [];
      dates.forEach((dObj) => {
        const daySlots = data.turnos?.[puesto.id]?.[dObj.iso];
        if (!daySlots) return;
        Object.entries(daySlots).forEach(([franja, cell]) => {
          if (cell.estado === 'DISPONIBLE') {
            coberturas.push({
              fecha: dObj.formatted,
              franja: cell.horarioCustom ? `${franja} (${cell.horarioCustom})` : franja,
              cc: cell.dispCC || 'DISPONIBLE',
              nombre: cell.dispNombre || 'CUBIERTO POR DISPONIBLE',
              nota: cell.nota || 'Cobertura Disponible',
              bg: 'FFFFFF',
            });
          } else if (cell.estado === 'ADICIONAL') {
            const colabCub = data.colaboradores.find((c) => c.cc === cell.cc);
            coberturas.push({
              fecha: dObj.formatted,
              franja: cell.horarioCustom ? `${franja} (${cell.horarioCustom})` : franja,
              cc: cell.cc,
              nombre: colabCub ? colabCub.nombre : 'ADICIONAL',
              nota: cell.nota || 'Cobertura Turno Adicional',
              bg: 'BBF7D0',
            });
          } else if (cell.estado === 'BACKUP') {
            const colabBak = data.colaboradores.find((c) => c.cc === cell.cc);
            coberturas.push({
              fecha: dObj.formatted,
              franja: cell.horarioCustom ? `${franja} (${cell.horarioCustom})` : franja,
              cc: cell.cc,
              nombre: colabBak ? colabBak.nombre : 'BACKUP',
              nota: cell.nota || 'Cobertura Backup',
              bg: getColorHex(cell.color || 'amber'),
            });
          }
        });
      });

      const totalSubRows = Math.max(
        Math.max(novedadesPuesto.length, 1),
        Math.max(coberturas.length, 1)
      );

      for (let i = 0; i < totalSubRows; i++) {
        const rData = rowsProg.length;
        const rowData = makeBlankRow(totalCols);

        // --- Lado Izquierdo: Subtabla 1 (Novedades, incluye Ingreso a la operación e Inducción) ---
        if (novedadesPuesto.length === 0 && i === 0) {
          for (let c = sub1Start; c <= sub1End; c++) {
            rowData[c] = makeStyledCell(
              c === sub1Start ? 'Sin novedades registradas en esta quincena' : '',
              'FFFFFF',
              '475569',
              false,
              'center',
              true
            );
          }
          mergesProg.push({ s: { r: rData, c: sub1Start }, e: { r: rData, c: sub1End } });
        } else if (i < novedadesPuesto.length) {
          const n = novedadesPuesto[i];
          const rangoFecha =
            n.fechaInicio === n.fechaFin
              ? ColombiaHolidays.formatDDMMYYYY(n.fechaInicio)
              : `${ColombiaHolidays.formatDDMMYYYY(n.fechaInicio)} - ${ColombiaHolidays.formatDDMMYYYY(n.fechaFin)}`;
          const detalleNov = `${n.tipo}${n.observacion ? ': ' + n.observacion : ''}`;

          rowData[sub1Start] = makeStyledCell(rangoFecha, 'FFFFFF', '000000', true, 'center', true);
          rowData[sub1Start + 1] = makeStyledCell(n.turno || 'Según malla', 'FFFFFF', '000000', true, 'center', true);
          rowData[sub1Start + 2] = makeStyledCell(n.cc, getColorHex(n.color), '000000', true, 'center', true);
          rowData[sub1Start + 3] = makeStyledCell(n.nombre, 'FFFFFF', '000000', false, 'left', true);
          rowData[sub1Start + 4] = makeStyledCell('', 'FFFFFF', '000000', false, 'left', true);
          rowData[sub1Start + 5] = makeStyledCell(detalleNov, 'FFFFFF', '000000', true, 'left', true);
          rowData[sub1Start + 6] = makeStyledCell('', 'FFFFFF', '000000', true, 'left', true);

          mergesProg.push({ s: { r: rData, c: sub1Start + 3 }, e: { r: rData, c: sub1Start + 4 } });
          mergesProg.push({ s: { r: rData, c: sub1Start + 5 }, e: { r: rData, c: sub1Start + 6 } });
        }

        // --- Lado Derecho: Subtabla 2 (Coberturas) ---
        if (coberturas.length === 0 && i === 0) {
          for (let c = sub2Start; c <= sub2End; c++) {
            rowData[c] = makeStyledCell(
              c === sub2Start ? 'Sin coberturas registradas en esta quincena' : '',
              'FFFFFF',
              '475569',
              false,
              'center',
              true
            );
          }
          mergesProg.push({ s: { r: rData, c: sub2Start }, e: { r: rData, c: sub2End } });
        } else if (i < coberturas.length) {
          const cob = coberturas[i];

          rowData[sub2Start] = makeStyledCell(cob.fecha, 'FFFFFF', '000000', true, 'center', true);
          rowData[sub2Start + 1] = makeStyledCell(cob.franja, 'FFFFFF', '000000', true, 'center', true);
          rowData[sub2Start + 2] = makeStyledCell(cob.cc, cob.bg, '000000', true, 'center', true);
          rowData[sub2Start + 3] = makeStyledCell(cob.nombre, 'FFFFFF', '000000', false, 'left', true);
          rowData[sub2Start + 4] = makeStyledCell('', 'FFFFFF', '000000', false, 'left', true);
          rowData[sub2Start + 5] = makeStyledCell(cob.nota, 'FFFFFF', '000000', false, 'left', true);
          rowData[sub2Start + 6] = makeStyledCell('', 'FFFFFF', '000000', false, 'left', true);

          mergesProg.push({ s: { r: rData, c: sub2Start + 3 }, e: { r: rData, c: sub2Start + 4 } });
          mergesProg.push({ s: { r: rData, c: sub2Start + 5 }, e: { r: rData, c: sub2Start + 6 } });
        }

        rowsProg.push(rowData);
        rowHeightsProg[rData] = { hpt: 20 };
      }

      // Dos filas en blanco entre puestos
      rowsProg.push(makeBlankRow(totalCols));
      rowsProg.push(makeBlankRow(totalCols));
    });

    const wsProg = XLSX.utils.aoa_to_sheet(rowsProg);
    wsProg['!merges'] = mergesProg;
    wsProg['!rows'] = rowHeightsProg;
    wsProg['!cols'] = [
      { wch: 3 }, // Columna A margen izquierdo
      { wch: 25 }, // Columna B nombres de puesto / horarios
      ...new Array(totalCols - 2).fill(null).map(() => ({ wch: 15 })),
    ];
    XLSX.utils.book_append_sheet(wb, wsProg, 'Programacion_Zona');

    // ==================== HOJA 2: ADICIONALES Y NO PRESTADOS ====================
    const { adicionales, noPrestados } = getConsolidadosQuincena(data, dates, zonaFilter);
    const rowsCons = [];
    const mergesCons = [];

    // Fila 1 vacía superior
    rowsCons.push(makeBlankRow(7));

    // Bloque Adicionales (Columnas B..G, incluye adicionales manuales)
    const rAdicBanner = rowsCons.length;
    rowsCons.push(
      buildMergedRow(7, 1, 6, 'CONSOLIDADO DE SERVICIOS ADICIONALES', '15803D', 'FFFFFF', true, 'left', false)
    );
    mergesCons.push({ s: { r: rAdicBanner, c: 1 }, e: { r: rAdicBanner, c: 6 } });

    rowsCons.push([
      makeStyledCell('', 'FFFFFF', '000000', false, 'center', false),
      ...['FECHA', 'PUESTO', 'TURNO', '# IDENTIFICACIÓN', 'NOMBRE', 'MOTIVO'].map((h) =>
        makeStyledCell(h, 'DCFCE7', '14532D', true, 'center', true)
      ),
    ]);

    if (adicionales.length === 0) {
      rowsCons.push([
        makeStyledCell('', 'FFFFFF', '000000', false, 'center', false),
        ...new Array(6).fill(null).map(() => makeStyledCell('', 'FFFFFF', '000000', false, 'center', true)),
      ]);
    } else {
      adicionales.forEach((a) => {
        rowsCons.push([
          makeStyledCell('', 'FFFFFF', '000000', false, 'center', false),
          makeStyledCell(a.fecha, 'FFFFFF', '000000', false, 'center', true),
          makeStyledCell(a.puesto, 'FFFFFF', '000000', false, 'left', true),
          makeStyledCell(a.franja, 'FFFFFF', '000000', false, 'center', true),
          makeStyledCell(a.cc, 'BBF7D0', '14532D', true, 'center', true),
          makeStyledCell(a.nombre, 'FFFFFF', '000000', false, 'left', true),
          makeStyledCell(a.nota, 'FFFFFF', '000000', false, 'left', true),
        ]);
      });
    }

    rowsCons.push(makeBlankRow(7));

    // Bloque No Prestados (Columnas B..E)
    const rNoPrestBanner = rowsCons.length;
    rowsCons.push(
      buildMergedRow(7, 1, 4, 'CONSOLIDADO DE SERVICIOS NO PRESTADOS', 'B91C1C', 'FFFFFF', true, 'left', false)
    );
    mergesCons.push({ s: { r: rNoPrestBanner, c: 1 }, e: { r: rNoPrestBanner, c: 4 } });

    rowsCons.push([
      makeStyledCell('', 'FFFFFF', '000000', false, 'center', false),
      ...['FECHA', 'PUESTO', 'TURNO', 'MOTIVO'].map((h) =>
        makeStyledCell(h, 'FEE2E2', '991B1B', true, 'center', true)
      ),
      makeStyledCell('', 'FFFFFF', '000000', false, 'center', false),
      makeStyledCell('', 'FFFFFF', '000000', false, 'center', false),
    ]);

    if (noPrestados.length === 0) {
      rowsCons.push([
        makeStyledCell('', 'FFFFFF', '000000', false, 'center', false),
        ...new Array(4).fill(null).map(() => makeStyledCell('', 'FFFFFF', '000000', false, 'center', true)),
        makeStyledCell('', 'FFFFFF', '000000', false, 'center', false),
        makeStyledCell('', 'FFFFFF', '000000', false, 'center', false),
      ]);
    } else {
      noPrestados.forEach((np) => {
        rowsCons.push([
          makeStyledCell('', 'FFFFFF', '000000', false, 'center', false),
          makeStyledCell(np.fecha, 'FFFFFF', '000000', false, 'center', true),
          makeStyledCell(np.puesto, 'FFFFFF', '000000', false, 'left', true),
          makeStyledCell(np.franja, 'FFFFFF', '000000', false, 'center', true),
          makeStyledCell(np.nota, 'FFFFFF', '000000', false, 'left', true),
          makeStyledCell('', 'FFFFFF', '000000', false, 'center', false),
          makeStyledCell('', 'FFFFFF', '000000', false, 'center', false),
        ]);
      });
    }

    const wsCons = XLSX.utils.aoa_to_sheet(rowsCons);
    wsCons['!merges'] = mergesCons;
    wsCons['!cols'] = [
      { wch: 3 },
      { wch: 15 },
      { wch: 34 },
      { wch: 18 },
      { wch: 28 },
      { wch: 32 },
      { wch: 34 },
    ];
    XLSX.utils.book_append_sheet(wb, wsCons, 'Adicionales_y_NoPrestados');

    const safeZone = (zonaFilter || 'GENERAL').replace(/[^A-Za-z0-9]/g, '_');
    XLSX.writeFile(wb, `Programacion_${safeZone}_${year}_M${month + 1}_Q${quincena}.xlsx`);
  }

  /**
   * Construye los datos diarios del reporte individual tipo calendario
   * (Soporta 'ALL' para el mes completo, '1' para 1ra quincena o '2' para 2da quincena).
   */
  function getEmpleadoCalendarioData(data, cc, year, month, quincena) {
    const colab = data.colaboradores.find((c) => c.cc === cc);
    const dates =
      quincena === 'ALL'
        ? ColombiaHolidays.getMonthDates(year, month)
        : ColombiaHolidays.getQuincenaDates(year, month, Number(quincena));

    const eventosPorFecha = {};
    dates.forEach((dObj) => {
      const items = [];

      const nov = data.novedades.find(
        (n) => n.cc === cc && dObj.iso >= n.fechaInicio && dObj.iso <= n.fechaFin
      );
      if (nov) {
        items.push({
          texto:
            nov.tipo === 'Inducción'
              ? `INDUCCIÓN (${nov.turno})`
              : `NOVEDAD: ${nov.tipo}`,
          puesto: '',
          cssClass: nov.tipo === 'Inducción' ? 'cal-turno-diurno' : 'cal-turno-novedad',
          excelBg: nov.tipo === 'Inducción' ? 'E0F2FE' : 'FECACA',
          excelFont: nov.tipo === 'Inducción' ? '0369A1' : '991B1B',
        });
      }

      data.puestos.forEach((puesto) => {
        const daySlots = data.turnos?.[puesto.id]?.[dObj.iso];
        if (!daySlots) return;

        Object.entries(daySlots).forEach(([franja, cell]) => {
          const matchesTitularOrAdicional = cell.cc === cc;
          const matchesDisponible = cell.estado === 'DISPONIBLE' && cell.dispCC === cc;
          if (!matchesTitularOrAdicional && !matchesDisponible) return;

          // Evitar duplicar evento si es el puesto BACKUP y ya está registrado en el puesto cubierto
          if (puesto.tipo === 'BACKUP' && cell.puestoCubiertoId) return;

          const horarioLabel = cell.horarioCustom ? cell.horarioCustom : franja;
          const puestoDestinoLabel =
            puesto.tipo === 'BACKUP' && cell.puestoCubiertoNombre
              ? cell.puestoCubiertoNombre
              : puesto.nombre;

          if (cell.estado === 'ADICIONAL') {
            items.push({
              texto: `ADICIONAL (${horarioLabel})`,
              puesto: puestoDestinoLabel,
              cssClass: 'cal-turno-adicional',
              excelBg: 'BBF7D0',
              excelFont: '14532D',
            });
          } else if (cell.estado === 'BACKUP') {
            items.push({
              texto: `BACKUP (${horarioLabel})`,
              puesto: puestoDestinoLabel,
              cssClass: 'cal-turno-diurno',
              excelBg: 'FDE68A',
              excelFont: '78350F',
            });
          } else if (matchesDisponible) {
            items.push({
              texto: `DISPONIBLE (${horarioLabel})`,
              puesto: puestoDestinoLabel,
              cssClass: 'cal-turno-diurno',
              excelBg: 'FEF08A',
              excelFont: '0F172A',
            });
          } else if (cell.estado === 'NO_PRESTADO') {
            items.push({
              texto: `NO PRESTADO (${horarioLabel})`,
              puesto: puestoDestinoLabel,
              cssClass: 'cal-turno-novedad',
              excelBg: 'FECACA',
              excelFont: '991B1B',
            });
          } else if (franja === 'DESCANSO') {
            items.push({
              texto: 'DESCANSO',
              puesto: puestoDestinoLabel,
              cssClass: 'cal-turno-descanso',
              excelBg: 'FFFFFF',
              excelFont: '0F172A',
            });
          } else if (franja === '18:00 - 06:00') {
            items.push({
              texto: `NOCTURNO (${horarioLabel})`,
              puesto: puestoDestinoLabel,
              cssClass: 'cal-turno-nocturno',
              excelBg: 'CBD5E1',
              excelFont: '0F172A',
            });
          } else {
            items.push({
              texto: `DIURNO (${horarioLabel})`,
              puesto: puestoDestinoLabel,
              cssClass: 'cal-turno-diurno',
              excelBg: 'FEF08A',
              excelFont: '0F172A',
            });
          }
        });
      });

      // Incluir adicionales manuales en el calendario individual del colaborador
      const manuales = Array.isArray(data.adicionalesManuales) ? data.adicionalesManuales : [];
      manuales
        .filter((m) => m.cc === cc && m.fecha === dObj.iso)
        .forEach((m) => {
          items.push({
            texto: `ADICIONAL MANUAL (${m.franja})`,
            puesto: m.puesto,
            cssClass: 'cal-turno-adicional',
            excelBg: 'BBF7D0',
            excelFont: '14532D',
          });
        });

      eventosPorFecha[dObj.iso] = items;
    });

    return { colab, dates, eventosPorFecha };
  }

  function exportarCalendarioIndividualExcel(data, cc, year, month, quincena) {
    const { colab, dates, eventosPorFecha } = getEmpleadoCalendarioData(
      data,
      cc,
      year,
      month,
      quincena
    );
    if (!colab) return;

    const rows = [
      [makeStyledCell('REPORTE INDIVIDUAL DE TURNOS (FORMATO CALENDARIO)', '0F294A', 'FFFFFF', true, 'left')],
      [
        makeStyledCell(`COLABORADOR: ${colab.nombre}`, 'F1F5F9', '0F172A', true, 'left'),
        makeStyledCell(`CC: ${colab.cc}`, 'F1F5F9', '0F172A', true, 'left'),
        makeStyledCell(`CARGO: ${colab.cargo}`, 'F1F5F9', '0F172A', true, 'left'),
      ],
      [makeStyledCell(`PERIODO: ${dates[0].formatted} al ${dates[dates.length - 1].formatted}`, 'DBEAFE', '0F294A', true, 'left')],
      [],
      ['LUNES', 'MARTES', 'MIÉRCOLES', 'JUEVES', 'VIERNES', 'SÁBADO', 'DOMINGO'].map((d, i) =>
        makeStyledCell(d, '0F294A', i === 6 ? 'FCA5A5' : 'FFFFFF', true)
      ),
    ];

    const firstDateParts = dates[0].iso.split('-').map(Number);
    const firstJsDay = new Date(firstDateParts[0], firstDateParts[1] - 1, firstDateParts[2]).getDay();
    const startOffset = firstJsDay === 0 ? 6 : firstJsDay - 1;

    let currentWeek = new Array(startOffset).fill(makeStyledCell('', 'F1F5F9', '64748B'));
    dates.forEach((dObj) => {
      const evs = eventosPorFecha[dObj.iso] || [];
      const firstEv = evs[0];
      const desc =
        evs.length > 0
          ? `Día ${dObj.dayNumber}\n` + evs.map((e) => `${e.texto}${e.puesto ? '\n' + e.puesto : ''}`).join('\n')
          : `Día ${dObj.dayNumber}\nSIN PROGRAMACIÓN`;

      currentWeek.push(
        makeStyledCell(
          desc,
          firstEv ? firstEv.excelBg : 'FFFFFF',
          dObj.isRed ? 'DC2626' : firstEv ? firstEv.excelFont : '64748B',
          true
        )
      );

      if (currentWeek.length === 7) {
        rows.push(currentWeek);
        currentWeek = [];
      }
    });

    if (currentWeek.length > 0) {
      while (currentWeek.length < 7) {
        currentWeek.push(makeStyledCell('', 'F1F5F9', '64748B'));
      }
      rows.push(currentWeek);
    }

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = new Array(7).fill({ wch: 24 });
    XLSX.utils.book_append_sheet(wb, ws, 'Calendario_Individual');
    XLSX.writeFile(wb, `Calendario_${colab.cc}_${year}_M${month + 1}_${quincena}.xlsx`);
  }

  async function exportarCalendarioIndividualPDF(cc, year, month, quincena) {
    const element = document.getElementById('individual-calendar-printable');
    element.classList.add('pdf-export-mode');

    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 120)));

    const opt = {
      margin: [0.2, 0.2, 0.2, 0.2],
      filename: `Calendario_Turnos_${cc}_${year}_M${month + 1}_${quincena}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: {
        scale: 2,
        useCORS: true,
        windowWidth: 1060,
        scrollY: 0,
      },
      jsPDF: { unit: 'in', format: 'letter', orientation: 'landscape' },
      pagebreak: { mode: ['avoid-all'] },
    };

    try {
      await html2pdf().set(opt).from(element).save();
    } finally {
      element.classList.remove('pdf-export-mode');
    }
  }

  return {
    getConsolidadosQuincena,
    exportarQuincenaExcel,
    getEmpleadoCalendarioData,
    exportarCalendarioIndividualExcel,
    exportarCalendarioIndividualPDF,
  };
})();
