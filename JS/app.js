/**
 * Controlador Principal de Interfaz (UI) — VISE LTDA
 */
const ViseApp = (() => {
  let currentSession = null;
  let activeZona = 'SUBA';
  let currentYear = new Date().getFullYear();
  let currentMonth = new Date().getMonth();
  let currentQuincena = new Date().getDate() <= 15 ? 1 : 2;
  let highlightedCC = null;
  let editingShiftContext = null;

  // Estado de filtro del Historial de Novedades (por defecto quincena actual)
  let histNovYear = new Date().getFullYear();
  let histNovMonth = new Date().getMonth();
  let histNovQuincena = String(new Date().getDate() <= 15 ? 1 : 2);

  const ZONA_NEMOCON = 'NEMOCÓN - SUESCA Y CC';

  function getLocalIsoDate(dateObj = new Date()) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function showLoader(msg = 'Procesando...') {
    document.getElementById('loader-text').textContent = msg;
    document.getElementById('global-loader').classList.remove('hidden');
  }

  function hideLoader() {
    document.getElementById('global-loader').classList.add('hidden');
  }

  function startClock() {
    const update = () => {
      const now = new Date();
      const dd = String(now.getDate()).padStart(2, '0');
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const yyyy = now.getFullYear();
      const hh = String(now.getHours()).padStart(2, '0');
      const min = String(now.getMinutes()).padStart(2, '0');
      const ss = String(now.getSeconds()).padStart(2, '0');

      const turnoTag =
        now.getHours() >= 6 && now.getHours() < 18
          ? 'Turno Diurno (06:00 - 18:00)'
          : 'Turno Nocturno (18:00 - 06:00)';

      const clockEl = document.querySelector('#live-clock span');
      if (clockEl) {
        clockEl.textContent = `${dd}/${mm}/${yyyy} ${hh}:${min}:${ss} · ${turnoTag}`;
      }
    };
    update();
    setInterval(update, 1000);

    // Actualizar automáticamente los 3 reportes cada minuto (cambio automático a las 04:00 y 16:00)
    setInterval(() => {
      const repTab = document.getElementById('tab-reportes');
      if (repTab && repTab.classList.contains('active')) {
        renderReportesTab();
      }
    }, 60000);
  }

  function initPeriodSelectors() {
    ['filter-year', 'gen-year'].forEach((id) => {
      const yearSel = document.getElementById(id);
      if (!yearSel) return;
      yearSel.innerHTML = '';
      for (let y = currentYear - 1; y <= currentYear + 2; y++) {
        const opt = document.createElement('option');
        opt.value = y;
        opt.textContent = y;
        if (y === currentYear) opt.selected = true;
        yearSel.appendChild(opt);
      }
    });

    document.getElementById('filter-month').value = String(currentMonth);
    document.getElementById('filter-quincena').value = String(currentQuincena);

    if (document.getElementById('gen-month')) {
      document.getElementById('gen-month').value = String(currentMonth);
    }
    if (document.getElementById('gen-quincena')) {
      document.getElementById('gen-quincena').value = String(currentQuincena);
    }

    const repFecha = document.getElementById('rep-fecha-ref');
    if (repFecha && !repFecha.value) {
      repFecha.value = getLocalIsoDate();
    }
  }

  function initHistNovSelectors() {
    const ySel = document.getElementById('hist-nov-year');
    if (!ySel || ySel.options.length > 0) return;
    for (let y = histNovYear - 1; y <= histNovYear + 2; y++) {
      const opt = document.createElement('option');
      opt.value = y;
      opt.textContent = y;
      if (y === histNovYear) opt.selected = true;
      ySel.appendChild(opt);
    }
    const mSel = document.getElementById('hist-nov-month');
    const qSel = document.getElementById('hist-nov-quincena');
    if (mSel) mSel.value = String(histNovMonth);
    if (qSel) qSel.value = histNovQuincena;
  }

  function handleAuthLost() {
    currentSession = null;
    highlightedCC = null;
    document.getElementById('app-container')?.classList.add('hidden');
    document.getElementById('login-screen')?.classList.remove('hidden');
  }

  function applySessionUI(session) {
    currentSession = session;
    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('app-container').classList.remove('hidden');

    const badge = document.getElementById('user-role-badge');
    const zoneBar = document.getElementById('zone-tabs-bar');
    const puestoZonaSel = document.getElementById('puesto-zona');

    if (session.rol === 'COORDINADOR') {
      badge.textContent = `${session.nombre} (COORDINADOR)`;
      zoneBar.classList.remove('hidden');
      activeZona = document.querySelector('.zone-tab.active')?.dataset.zona || 'SUBA';
      puestoZonaSel.disabled = false;
      puestoZonaSel.value = activeZona;
    } else {
      badge.textContent = `${session.nombre}`;
      zoneBar.classList.add('hidden');
      activeZona = session.zona;
      puestoZonaSel.value = session.zona;
      puestoZonaSel.disabled = true;
    }

    refreshAllViews();
  }

  function refreshAllViews() {
    renderDashboard();
    renderPersonalTab();
    renderGeneradorTab();
    renderNovedadesTab();
    renderIndividualTab();
    renderReportesTab();
  }

  // ==================== RESALTADO POR CLIC ====================
  function toggleColabHighlight(cc) {
    if (!cc) return;
    highlightedCC = highlightedCC === cc ? null : cc;
    applyColabHighlight();
  }

  function applyColabHighlight() {
    const clearBtn = document.getElementById('btn-clear-highlight');
    if (highlightedCC) {
      clearBtn.classList.remove('hidden');
    } else {
      clearBtn.classList.add('hidden');
    }

    document.querySelectorAll('.colab-chip').forEach((chip) => {
      if (highlightedCC && chip.dataset.cc === highlightedCC) {
        chip.classList.add('active-highlight');
      } else {
        chip.classList.remove('active-highlight');
      }
    });

    document.querySelectorAll('.shift-cell').forEach((cell) => {
      if (highlightedCC && cell.dataset.cc === highlightedCC) {
        cell.classList.add('highlighted-cell');
      } else {
        cell.classList.remove('highlighted-cell');
      }
    });
  }

  // ==================== TAB 1: DASHBOARD ====================
  function renderDashboard() {
    const data = ViseStorage.loadData();
    const dates = ColombiaHolidays.getQuincenaDates(currentYear, currentMonth, currentQuincena);
    const startIso = dates[0].iso;
    const endIso = dates[dates.length - 1].iso;

    document.getElementById('active-zone-title').textContent = `ZONA: ${activeZona}`;

    // 1. Personal en servicio en el turno en curso
    const enServicioInfo = ViseScheduler.getPersonalEnServicioActual(data, startIso, activeZona);
    const fechaActivaIso = enServicioInfo.evalDate || enServicioInfo.fechaIso || startIso;
    const franjaActiva = enServicioInfo.franjaActual || enServicioInfo.franja || '--';
    const itemsActivos = enServicioInfo.activos || enServicioInfo.items || [];

    document.getElementById('active-shift-label').textContent =
      `${franjaActiva} · ${ColombiaHolidays.formatDDMMYYYY(fechaActivaIso)}`;

    const tbodyServ = document.getElementById('tbody-en-servicio');
    if (itemsActivos.length === 0) {
      tbodyServ.innerHTML = `<tr><td colspan="5">No hay personal registrado en servicio en este momento para la zona ${activeZona}.</td></tr>`;
    } else {
      tbodyServ.innerHTML = itemsActivos
        .map(
          (item) => `
          <tr>
            <td><strong>${item.puestoNombre || item.puesto}</strong></td>
            <td>${item.franja}</td>
            <td><strong>${item.cc}</strong></td>
            <td>${item.nombre}</td>
            <td><span class="zone-pill">${item.estado}</span></td>
          </tr>`
        )
        .join('');
    }

    // 2. Alertas de turnos vacíos (excluyendo No Convencionales, Backup y Descansos)
    const emptyAlerts = ViseScheduler.detectarTurnosVacios
      ? ViseScheduler.detectarTurnosVacios(data, dates, activeZona)
      : ViseScheduler.getTurnosVaciosAlerts(data, dates, activeZona);

    const alertBox = document.getElementById('empty-shifts-alert');
    if (emptyAlerts.length > 0) {
      alertBox.classList.remove('hidden');
      alertBox.innerHTML = `<strong><i class="fa-solid fa-triangle-exclamation"></i> Atención:</strong> Existen <strong>${emptyAlerts.length}</strong> turno(s) vacío(s) sin cubrir en esta quincena (${emptyAlerts
        .slice(0, 4)
        .map((a) => `${a.puesto} ${a.fecha} [${a.franja}]`)
        .join(', ')}${emptyAlerts.length > 4 ? '...' : ''}).`;
    } else {
      alertBox.classList.add('hidden');
    }

    // 3. Renderizado de mallas independientes por puesto
    const puestosZona = data.puestos.filter((p) => p.zona === activeZona);
    const container = document.getElementById('puestos-container');

    if (puestosZona.length === 0) {
      container.innerHTML = `<div class="card" style="padding:20px; text-align:center;">No hay puestos creados en la zona <strong>${activeZona}</strong>. Ve a <em>Puestos y Colaboradores</em> para registrar uno.</div>`;
    } else {
      container.innerHTML = puestosZona
        .map((puesto) => {
          const esBackup = puesto.tipo === 'BACKUP';
          const esNoConv = ViseScheduler.isNoConvencional(puesto.tipo);
          const franjasBase = esBackup
            ? ViseStorage.BACKUP_FRANJAS
            : ViseStorage.STANDARD_FRANJAS;

          const colabsPuesto = ViseStorage.sortColaboradoresByColor(
            data.colaboradores.filter((c) => {
              if (c.puestoId !== puesto.id) return false;
              if (c.estado === 'ACTIVO') return true;
              return c.fechaRetiro && c.fechaRetiro >= startIso;
            })
          );

          const chipsHtml =
            colabsPuesto.length === 0
              ? `<span style="font-size:0.8rem; color:#334155;">Sin titulares asignados</span>`
              : colabsPuesto
                  .map(
                    (c) => `
                    <div class="colab-chip color-${c.color}" data-cc="${c.cc}" title="Clic para resaltar toda la programación de ${c.nombre}">
                      <span>${c.nombre}</span>
                      <span>(${c.cc})</span>
                    </div>`
                  )
                  .join('');

          const daysHeaderHtml = dates
            .map(
              (d) =>
                `<th class="matrix-day-header ${d.isRed ? 'text-holiday-red' : ''}">${d.dayName}</th>`
            )
            .join('');

          const datesHeaderHtml = dates
            .map(
              (d) =>
                `<th class="matrix-date-header ${d.isRed ? 'text-holiday-red' : ''}">${d.formatted}</th>`
            )
            .join('');

          // Novedades del puesto en la quincena (para renderizar fila INDUCCIÓN debajo de DESCANSO si aplica)
          const novedadesPuesto = data.novedades.filter(
            (n) => n.puestoId === puesto.id && n.fechaInicio <= endIso && n.fechaFin >= startIso
          );
          const novedadesInduccionPuesto = novedadesPuesto.filter((n) => n.tipo === 'Inducción');

          const renderFranjaRow = (franja) => {
            const cellsHtml = dates
              .map((dObj) => {
                const cell = data.turnos?.[puesto.id]?.[dObj.iso]?.[franja];
                let cellClass = 'color-vacio';
                let cellLabel = 'VACÍO';
                let cellCC = '';

                if (!cell || cell.estado === 'VACIO') {
                  if (esNoConv || esBackup || franja === 'DESCANSO' || franja === 'OTRO') {
                    cellClass = 'color-blank-noconv';
                    cellLabel = '';
                  } else {
                    cellClass = 'color-vacio';
                    cellLabel = 'VACÍO';
                  }
                } else if (cell.estado === 'DISPONIBLE') {
                  cellClass = 'color-disponible';
                  cellCC = cell.dispCC || '';
                  cellLabel = cell.dispCC ? `DISP.<br>${cell.dispCC}` : 'DISPONIBLE';
                } else if (cell.estado === 'NO_PRESTADO') {
                  cellClass = 'color-no-prestado';
                  cellCC = cell.cc || '';
                  cellLabel = 'NO PRESTADO';
                } else if (cell.estado === 'ADICIONAL') {
                  cellClass = 'color-adicional';
                  cellCC = cell.cc || '';
                  cellLabel = `ADIC.<br>${cell.cc}`;
                } else if (cell.estado === 'BACKUP') {
                  cellClass = `color-${cell.color || 'amber'}`;
                  cellCC = cell.cc || '';
                  cellLabel = `BACKUP<br>${cell.cc}`;
                } else {
                  // TITULAR
                  cellClass = `color-${cell.color || 'gris'}`;
                  cellCC = cell.cc || '';

                  if (esBackup) {
                    // En puestos BACKUP se muestra el PUESTO donde laboró (no la CC)
                    const pLabel = cell.puestoCubiertoNombre || cell.nota || 'DESCANSO';
                    if (franja === 'OTRO' && cell.horarioCustom) {
                      cellLabel = `<strong>${pLabel}</strong><br><small>${cell.horarioCustom}</small>`;
                    } else {
                      cellLabel = `<strong>${pLabel}</strong>`;
                    }
                  } else {
                    cellLabel = cell.horarioCustom
                      ? `${cell.cc}<br><small>${cell.horarioCustom}</small>`
                      : cell.cc;
                  }
                }

                return `<td class="shift-cell ${cellClass}"
                            data-puesto="${puesto.id}"
                            data-date="${dObj.iso}"
                            data-franja="${franja}"
                            data-cc="${cellCC}">${cellLabel}</td>`;
              })
              .join('');

            return `
              <tr>
                <td class="matrix-col-fixed">${franja}</td>
                ${cellsHtml}
              </tr>`;
          };

          // Construir filas del puesto: si existe Inducción en esta quincena, se renderiza debajo de DESCANSO
          let rowsHtml = '';
          franjasBase.forEach((franja) => {
            rowsHtml += renderFranjaRow(franja);

            if (franja === 'DESCANSO' && novedadesInduccionPuesto.length > 0) {
              const induccionCellsHtml = dates
                .map((dObj) => {
                  const novInd = novedadesInduccionPuesto.find(
                    (n) => dObj.iso >= n.fechaInicio && dObj.iso <= n.fechaFin
                  );
                  if (!novInd) {
                    return `<td class="color-blank-noconv"></td>`;
                  }
                  return `<td class="color-${novInd.color || 'gris'}" data-cc="${novInd.cc}" title="${novInd.nombre} · Inducción (${novInd.turno})">
                    <strong>${novInd.cc}</strong><br><small>${novInd.turno}</small>
                  </td>`;
                })
                .join('');

              rowsHtml += `
                <tr>
                  <td class="matrix-col-fixed" style="background:#e0f2fe; color:#0369a1; font-weight:700;">INDUCCIÓN</td>
                  ${induccionCellsHtml}
                </tr>`;
            }
          });

          // Subtabla izquierda: Novedades del puesto (incluye Ingreso a la operación e Inducción)
          const novLeftRows =
            novedadesPuesto.length === 0
              ? `<tr><td colspan="5">Sin novedades registradas en esta quincena.</td></tr>`
              : novedadesPuesto
                  .map((n) => {
                    const fechaTexto =
                      n.fechaInicio === n.fechaFin
                        ? ColombiaHolidays.formatDDMMYYYY(n.fechaInicio)
                        : `${ColombiaHolidays.formatDDMMYYYY(n.fechaInicio)} - ${ColombiaHolidays.formatDDMMYYYY(n.fechaFin)}`;
                    return `
                      <tr>
                        <td><strong>${fechaTexto}</strong></td>
                        <td><strong>${n.turno || 'Según malla'}</strong></td>
                        <td class="color-${n.color}"><strong>${n.cc}</strong></td>
                        <td>${n.nombre}</td>
                        <td><strong>${n.tipo}</strong>${n.observacion ? ': ' + n.observacion : ''}</td>
                      </tr>`;
                  })
                  .join('');

          // Subtabla derecha: Coberturas (Disponibles, Adicionales y Backup)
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
                  css: 'color-disponible',
                });
              } else if (cell.estado === 'ADICIONAL') {
                const colabCub = data.colaboradores.find((c) => c.cc === cell.cc);
                coberturas.push({
                  fecha: dObj.formatted,
                  franja: cell.horarioCustom ? `${franja} (${cell.horarioCustom})` : franja,
                  cc: cell.cc,
                  nombre: colabCub ? colabCub.nombre : 'COLABORADOR ADICIONAL',
                  nota: cell.nota || 'Turno Adicional',
                  css: 'color-adicional',
                });
              } else if (cell.estado === 'BACKUP') {
                const colabBak = data.colaboradores.find((c) => c.cc === cell.cc);
                coberturas.push({
                  fecha: dObj.formatted,
                  franja: cell.horarioCustom ? `${franja} (${cell.horarioCustom})` : franja,
                  cc: cell.cc,
                  nombre: colabBak ? colabBak.nombre : 'COLABORADOR BACKUP',
                  nota: cell.nota || 'Cobertura Backup',
                  css: `color-${cell.color || 'amber'}`,
                });
              }
            });
          });

          const cobRightRows =
            coberturas.length === 0
              ? `<tr><td colspan="5">Sin coberturas registradas en esta quincena.</td></tr>`
              : coberturas
                  .map(
                    (c) => `
                    <tr>
                      <td><strong>${c.fecha}</strong></td>
                      <td><strong>${c.franja}</strong></td>
                      <td class="${c.css}"><strong>${c.cc}</strong></td>
                      <td>${c.nombre}</td>
                      <td>${c.nota}</td>
                    </tr>`
                  )
                  .join('');

          return `
            <div class="puesto-card">
              <div class="puesto-top-bar">
                <div class="puesto-title-group">
                  <strong>${puesto.nombre}</strong>
                  <span>CÓDIGO: ${puesto.codigo} · ${puesto.tipo}</span>
                </div>
                <div class="colabs-header-strip">${chipsHtml}</div>
              </div>

              <div class="table-responsive">
                <table class="matrix-table">
                  <thead>
                    <tr>
                      <th class="matrix-col-fixed">DÍA</th>
                      ${daysHeaderHtml}
                    </tr>
                    <tr>
                      <th class="matrix-col-fixed">HORARIO</th>
                      ${datesHeaderHtml}
                    </tr>
                  </thead>
                  <tbody>${rowsHtml}</tbody>
                </table>
              </div>

              <div class="puesto-subtables">
                <div class="subtable-box">
                  <div class="subtable-title-left">
                    <i class="fa-solid fa-circle-exclamation"></i> NOVEDADES
                  </div>
                  <table class="mini-table">
                    <thead>
                      <tr>
                        <th>FECHA</th>
                        <th>TURNO</th>
                        <th>CÉDULA</th>
                        <th>NOMBRE Y APELLIDOS</th>
                        <th>NOVEDAD / OBSERVACIÓN</th>
                      </tr>
                    </thead>
                    <tbody>${novLeftRows}</tbody>
                  </table>
                </div>

                <div class="subtable-box">
                  <div class="subtable-title-right">
                    <i class="fa-solid fa-user-check"></i> COLABORADORES QUE CUBRIERON LA NOVEDAD
                  </div>
                  <table class="mini-table">
                    <thead>
                      <tr>
                        <th>FECHA</th>
                        <th>TURNO</th>
                        <th>CÉDULA</th>
                        <th>NOMBRE Y APELLIDOS</th>
                        <th>COBERTURA</th>
                      </tr>
                    </thead>
                    <tbody>${cobRightRows}</tbody>
                  </table>
                </div>
              </div>
            </div>`;
        })
        .join('');
    }

    // 4. Consolidados inferiores (incluye adicionales manuales de otras zonas/contratos)
    const { adicionales, noPrestados } = ViseReports.getConsolidadosQuincena(data, dates, activeZona);
    document.getElementById('tbody-consolidado-adicionales').innerHTML =
      adicionales.length === 0
        ? `<tr><td colspan="6">Sin servicios adicionales en esta quincena.</td></tr>`
        : adicionales
            .map(
              (a) => `
              <tr>
                <td>${a.fecha}</td>
                <td>${a.puesto}</td>
                <td>${a.franja}</td>
                <td class="color-adicional"><strong>${a.cc}</strong></td>
                <td>${a.nombre}</td>
                <td>
                  ${a.nota}
                  ${
                    a.esManual
                      ? ` <button type="button" class="btn btn-danger btn-sm btn-del-manual-adic" data-id="${a.id}" title="Eliminar adicional manual"><i class="fa-solid fa-trash"></i></button>`
                      : ''
                  }
                </td>
              </tr>`
            )
            .join('');

    document.querySelectorAll('.btn-del-manual-adic').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!confirm('¿Eliminar este turno adicional?')) return;
        ViseStorage.deleteManualAdicional(btn.dataset.id);
        refreshAllViews();
      });
    });

    document.getElementById('tbody-consolidado-no-prestados').innerHTML =
      noPrestados.length === 0
        ? `<tr><td colspan="4">Sin servicios no prestados en esta quincena.</td></tr>`
        : noPrestados
            .map(
              (np) => `
              <tr>
                <td>${np.fecha}</td>
                <td>${np.puesto}</td>
                <td>${np.franja}</td>
                <td>${np.nota}</td>
              </tr>`
            )
            .join('');

    // Eventos de clic para resaltar colaborador (SIN hover/mouseover)
    document.querySelectorAll('.colab-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        toggleColabHighlight(chip.dataset.cc);
      });
    });

    // Eventos de clic en celdas de turno para editar
    document.querySelectorAll('.shift-cell').forEach((cell) => {
      cell.addEventListener('click', () => {
        if (cell.dataset.cc) {
          highlightedCC = cell.dataset.cc;
          applyColabHighlight();
        }
        openShiftEditModal(cell.dataset.puesto, cell.dataset.date, cell.dataset.franja);
      });
    });

    applyColabHighlight();
  }

  // ==================== MODAL EDICIÓN DE CELDA ====================
  function openShiftEditModal(puestoId, dateIso, franja) {
    const data = ViseStorage.loadData();
    const puesto = data.puestos.find((p) => p.id === puestoId);
    if (!puesto) return;

    editingShiftContext = { puestoId, dateIso, franja };
    const cell = data.turnos?.[puestoId]?.[dateIso]?.[franja] || { estado: 'VACIO' };
    const esBackup = puesto.tipo === 'BACKUP';

    document.getElementById('modal-shift-info').textContent =
      `Puesto: ${puesto.nombre} · Fecha: ${ColombiaHolidays.formatDDMMYYYY(dateIso)} · Franja: ${franja}`;

    const estadoSel = document.getElementById('edit-shift-estado');
    if (franja === 'DESCANSO') {
      estadoSel.innerHTML = `
        <option value="TITULAR">Titular Descansando</option>
        <option value="VACIO">Dejar en Blanco</option>
      `;
    } else if (esBackup) {
      estadoSel.innerHTML = `
        <option value="TITULAR">Asignar Cobertura / Puesto Laborado</option>
        <option value="VACIO">Dejar en Blanco</option>
      `;
    } else {
      estadoSel.innerHTML = `
        <option value="TITULAR">Titular del Puesto</option>
        <option value="BACKUP">Backup (Personal de Apoyo)</option>
        <option value="DISPONIBLE">Disponible</option>
        <option value="ADICIONAL">Turno Adicional</option>
        <option value="NO_PRESTADO">Servicio No Prestado</option>
        <option value="VACIO">Dejar Vacío / En Blanco</option>
      `;
    }

    estadoSel.value =
      franja === 'DESCANSO' && cell.estado !== 'TITULAR' ? 'VACIO' : cell.estado || 'VACIO';

    document.getElementById('edit-disp-cc').value = cell.dispCC || '';
    document.getElementById('edit-disp-nombre').value = cell.dispNombre || '';
    document.getElementById('edit-shift-horario').value = cell.horarioCustom || '';
    document.getElementById('edit-shift-nota').value = cell.nota || '';

    // Poblar selector de puestos de la zona para edición directa en puesto BACKUP
    const backupPuestoSel = document.getElementById('edit-backup-puesto-sel');
    if (backupPuestoSel) {
      const puestosZona = data.puestos.filter((p) => p.zona === puesto.zona && p.tipo !== 'BACKUP');
      backupPuestoSel.innerHTML =
        `<option value="">-- Seleccione puesto de la zona --</option>` +
        puestosZona.map((p) => `<option value="${p.id}">[${p.codigo}] ${p.nombre}</option>`).join('') +
        `<option value="MANUAL">-- Ingreso manual (Puesto fuera de zona / otro contrato) --</option>`;

      if (cell.puestoCubiertoId && puestosZona.some((p) => p.id === cell.puestoCubiertoId)) {
        backupPuestoSel.value = cell.puestoCubiertoId;
        document.getElementById('edit-backup-puesto-manual').value = '';
      } else if (cell.puestoCubiertoNombre) {
        backupPuestoSel.value = 'MANUAL';
        document.getElementById('edit-backup-puesto-manual').value = cell.puestoCubiertoNombre;
      } else {
        backupPuestoSel.value = '';
        document.getElementById('edit-backup-puesto-manual').value = '';
      }
      const motivoSel = document.getElementById('edit-backup-motivo');
      if (motivoSel) motivoSel.value = cell.motivoBackup || 'Cobertura operativa';
    }

    document.getElementById('adicional-continuity-alert').classList.add('hidden');
    document.getElementById('modal-default-actions').classList.remove('hidden');

    syncShiftModalFields(cell.cc || '');
    document.getElementById('modal-edit-shift').classList.remove('hidden');
  }

  function syncShiftModalFields(preselectCC = '') {
    if (!editingShiftContext) return;
    const data = ViseStorage.loadData();
    const puesto = data.puestos.find((p) => p.id === editingShiftContext.puestoId);
    const estado = document.getElementById('edit-shift-estado').value;
    const esBackup = puesto && puesto.tipo === 'BACKUP';

    const groupColab = document.getElementById('group-edit-colab');
    const groupDisp = document.getElementById('group-edit-disponible');
    const groupCustom = document.getElementById('group-edit-horario-custom');
    const groupBackupDest = document.getElementById('group-edit-backup-destino');
    const groupBackupManual = document.getElementById('group-edit-backup-puesto-manual');
    const colabSel = document.getElementById('edit-shift-cc');

    groupColab.classList.add('hidden');
    groupDisp.classList.add('hidden');
    groupCustom.classList.add('hidden');
    if (groupBackupDest) groupBackupDest.classList.add('hidden');
    if (groupBackupManual) groupBackupManual.classList.add('hidden');

    // En puesto BACKUP solo se permite horario manual en la fila "OTRO"
    if (esBackup) {
      if (editingShiftContext.franja === 'OTRO' && estado !== 'VACIO') {
        groupCustom.classList.remove('hidden');
      }
      if (estado === 'TITULAR' && editingShiftContext.franja !== 'DESCANSO' && groupBackupDest) {
        groupBackupDest.classList.remove('hidden');
        if (document.getElementById('edit-backup-puesto-sel')?.value === 'MANUAL' && groupBackupManual) {
          groupBackupManual.classList.remove('hidden');
        }
      }
      return;
    }

    if (puesto && puesto.tipo === 'NO_CONVENCIONAL_VARIABLE' && estado !== 'VACIO') {
      groupCustom.classList.remove('hidden');
    }

    if (estado === 'TITULAR') {
      groupColab.classList.remove('hidden');
      const titulares = ViseStorage.sortColaboradoresByColor(
        data.colaboradores.filter((c) => c.puestoId === puesto.id && c.estado === 'ACTIVO')
      );
      colabSel.innerHTML = titulares
        .map((c) => `<option value="${c.cc}">${c.nombre} (${c.cc})</option>`)
        .join('');
      if (preselectCC) colabSel.value = preselectCC;
    } else if (estado === 'BACKUP') {
      // Mostrar únicamente colaboradores asociados a puestos tipo BACKUP
      groupColab.classList.remove('hidden');
      const backupPostIds = new Set(
        data.puestos.filter((p) => p.tipo === 'BACKUP').map((p) => p.id)
      );
      const colabsBackup = data.colaboradores
        .filter((c) => c.estado === 'ACTIVO' && backupPostIds.has(c.puestoId))
        .sort((a, b) => a.nombre.localeCompare(b.nombre));

      colabSel.innerHTML =
        colabsBackup.length === 0
          ? `<option value="">-- No hay colaboradores Backup registrados --</option>`
          : colabsBackup
              .map((c) => {
                const bp = data.puestos.find((p) => p.id === c.puestoId);
                return `<option value="${c.cc}">${c.nombre} (${c.cc}) - ${bp ? bp.nombre : 'BACKUP'}</option>`;
              })
              .join('');
      if (preselectCC) colabSel.value = preselectCC;
    } else if (estado === 'ADICIONAL') {
      groupColab.classList.remove('hidden');
      const activos = data.colaboradores
        .filter((c) => c.estado === 'ACTIVO')
        .sort((a, b) => a.nombre.localeCompare(b.nombre));
      colabSel.innerHTML = activos
        .map((c) => `<option value="${c.cc}">${c.nombre} (${c.cc})</option>`)
        .join('');
      if (preselectCC) colabSel.value = preselectCC;
    } else if (estado === 'DISPONIBLE') {
      groupDisp.classList.remove('hidden');
    }
  }

  function commitShiftSave() {
    if (!editingShiftContext) return;
    const data = ViseStorage.loadData();
    const puesto = data.puestos.find((p) => p.id === editingShiftContext.puestoId);
    const esBackup = puesto && puesto.tipo === 'BACKUP';

    const estado = document.getElementById('edit-shift-estado').value;
    const cc = document.getElementById('edit-shift-cc').value;
    const dispCC = document.getElementById('edit-disp-cc').value;
    const dispNombre = document.getElementById('edit-disp-nombre').value;
    const horarioCustom = document.getElementById('edit-shift-horario').value;
    const nota = document.getElementById('edit-shift-nota').value;

    let backupPuestoId = '';
    let backupPuestoNombre = '';
    let backupMotivo = '';

    if (esBackup && estado === 'TITULAR' && editingShiftContext.franja !== 'DESCANSO') {
      const selVal = document.getElementById('edit-backup-puesto-sel')?.value || '';
      backupMotivo = document.getElementById('edit-backup-motivo')?.value || '';
      if (selVal === 'MANUAL') {
        backupPuestoNombre = (document.getElementById('edit-backup-puesto-manual')?.value || '').toUpperCase();
      } else if (selVal) {
        backupPuestoId = selVal;
        const pObj = data.puestos.find((p) => p.id === selVal);
        backupPuestoNombre = pObj ? pObj.nombre : selVal;
      }
    }

    ViseStorage.updateShiftCell({
      puestoId: editingShiftContext.puestoId,
      dateIso: editingShiftContext.dateIso,
      franja: editingShiftContext.franja,
      estado,
      cc,
      dispCC,
      dispNombre,
      horarioCustom,
      nota,
      backupPuestoId,
      backupPuestoNombre,
      backupMotivo,
    });

    document.getElementById('modal-edit-shift').classList.add('hidden');
    editingShiftContext = null;
    refreshAllViews();
  }

  // ==================== TAB 2: PUESTOS Y COLABORADORES ====================
  function syncColabColorOptions(preselectColor = '') {
    const data = ViseStorage.loadData();
    const puestoId = document.getElementById('colab-puesto')?.value;
    const puesto = data.puestos.find((p) => p.id === puestoId);
    const colorSel = document.getElementById('colab-color');
    if (!colorSel) return;

    if (puesto && puesto.tipo === 'BACKUP') {
      colorSel.innerHTML = `
        <option value="amber">Ámbar (Backup 1)</option>
        <option value="teal">Verde Azulado / Teal (Backup 2)</option>
        <option value="indigo">Índigo Suave (Backup 3)</option>
      `;
    } else {
      colorSel.innerHTML = `
        <option value="gris">Gris (Tripleta 1)</option>
        <option value="fucsia">Fucsia (Tripleta 2)</option>
        <option value="cian">Cian (Tripleta 3)</option>
      `;
    }
    if (preselectColor) {
      colorSel.value = preselectColor;
    }
  }

  function renderPersonalTab() {
    const data = ViseStorage.loadData();
    const puestosVisibles =
      currentSession.rol === 'COORDINADOR'
        ? data.puestos.filter((p) => p.zona === activeZona)
        : data.puestos.filter((p) => p.zona === currentSession.zona);

    document.getElementById('tbody-puestos').innerHTML =
      puestosVisibles.length === 0
        ? `<tr><td colspan="4">No hay puestos registrados en esta zona.</td></tr>`
        : puestosVisibles
            .map(
              (p) => `
              <tr>
                <td><strong>${p.codigo}</strong></td>
                <td>${p.nombre}</td>
                <td>${p.tipo}</td>
                <td style="white-space:nowrap;">
                  <button type="button" class="btn btn-primary btn-sm btn-edit-puesto" data-id="${p.id}">Editar</button>
                  <button type="button" class="btn btn-danger btn-sm btn-del-puesto" data-id="${p.id}">Eliminar</button>
                </td>
              </tr>`
            )
            .join('');

    const colabPuestoSel = document.getElementById('colab-puesto');
    const swapPuestoSel = document.getElementById('swap-puesto');
    const optionsPuestos = puestosVisibles
      .map((p) => `<option value="${p.id}">[${p.zona}] ${p.nombre}</option>`)
      .join('');
    colabPuestoSel.innerHTML = optionsPuestos;
    swapPuestoSel.innerHTML = optionsPuestos;

    syncColabColorOptions();

    const puestosIds = new Set(puestosVisibles.map((p) => p.id));
    const colabsVisibles = ViseStorage.sortColaboradoresByColor(
      data.colaboradores.filter((c) => puestosIds.has(c.puestoId))
    );

    document.getElementById('tbody-colaboradores').innerHTML =
      colabsVisibles.length === 0
        ? `<tr><td colspan="6">No hay colaboradores registrados en esta zona.</td></tr>`
        : colabsVisibles
            .map((c) => {
              const p = data.puestos.find((x) => x.id === c.puestoId);
              return `
                <tr>
                  <td><strong>${c.cc}</strong></td>
                  <td>${c.nombre}</td>
                  <td>${c.cargo}</td>
                  <td>${p ? p.nombre : ''}</td>
                  <td class="color-${c.color}"><strong>${c.color.toUpperCase()}</strong></td>
                  <td style="white-space:nowrap;">
                    <button type="button" class="btn btn-primary btn-sm btn-edit-colab" data-id="${c.id}">Editar</button>
                    <button type="button" class="btn btn-danger btn-sm btn-del-colab" data-id="${c.id}">Eliminar</button>
                  </td>
                </tr>`;
            })
            .join('');

    syncSwapColaboradoresSelects();

    document.querySelectorAll('.btn-edit-puesto').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = ViseStorage.loadData().puestos.find((x) => x.id === btn.dataset.id);
        if (!p) return;
        document.getElementById('puesto-edit-id').value = p.id;
        document.getElementById('puesto-zona').value = p.zona;
        document.getElementById('puesto-codigo').value = p.codigo;
        document.getElementById('puesto-nombre').value = p.nombre;
        document.getElementById('puesto-tipo').value = p.tipo;
        document.getElementById('puesto-form-title').textContent = 'Editar Puesto Operativo';
        document.getElementById('btn-cancel-edit-puesto').classList.remove('hidden');
      });
    });

    document.querySelectorAll('.btn-del-puesto').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!confirm('¿Desea eliminar este puesto y su programación asociada?')) return;
        ViseStorage.deletePuesto(btn.dataset.id);
        refreshAllViews();
      });
    });

    document.querySelectorAll('.btn-edit-colab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const c = ViseStorage.loadData().colaboradores.find((x) => x.id === btn.dataset.id);
        if (!c) return;

        const formColab = document.getElementById('form-colaborador');
        let editIdInput = document.getElementById('colab-edit-id');
        if (!editIdInput && formColab) {
          editIdInput = document.createElement('input');
          editIdInput.type = 'hidden';
          editIdInput.id = 'colab-edit-id';
          formColab.prepend(editIdInput);
        }
        if (editIdInput) editIdInput.value = c.id;

        document.getElementById('colab-cc').value = c.cc;
        document.getElementById('colab-nombre').value = c.nombre;
        document.getElementById('colab-cargo').value = c.cargo;
        document.getElementById('colab-puesto').value = c.puestoId;
        syncColabColorOptions(c.color);

        const ingresoEl =
          document.getElementById('colab-ingreso') || document.getElementById('colab-fecha-ingreso');
        if (ingresoEl) ingresoEl.value = c.fechaIngreso || '';

        const titleEl = document.getElementById('colab-form-title');
        if (titleEl) titleEl.textContent = 'Editar Colaborador';

        const cancelBtn =
          document.getElementById('btn-cancel-edit-colab') || document.getElementById('btn-cancel-colab');
        if (cancelBtn) cancelBtn.classList.remove('hidden');

        formColab?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    });

    document.querySelectorAll('.btn-del-colab').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!confirm('¿Desea eliminar este colaborador?')) return;
        ViseStorage.deleteColaborador(btn.dataset.id);
        refreshAllViews();
      });
    });
  }

  function syncSwapColaboradoresSelects() {
    const data = ViseStorage.loadData();
    const puestoId = document.getElementById('swap-puesto').value;
    const colabs = ViseStorage.sortColaboradoresByColor(
      data.colaboradores.filter((c) => c.puestoId === puestoId && c.estado === 'ACTIVO')
    );
    const opts = colabs
      .map((c) => `<option value="${c.id}">${c.nombre} (${c.color.toUpperCase()})</option>`)
      .join('');
    document.getElementById('swap-colab-a').innerHTML = opts;
    document.getElementById('swap-colab-b').innerHTML = opts;
    if (colabs.length >= 2) {
      document.getElementById('swap-colab-b').selectedIndex = 1;
    }
  }

  // ==================== TAB 3: GENERADOR ====================
  function renderGeneradorTab() {
    const data = ViseStorage.loadData();
    const puestosZona = data.puestos.filter((p) => p.zona === activeZona);
    const genSel = document.getElementById('gen-puesto');
    const prevVal = genSel.value;
    genSel.innerHTML = puestosZona
      .map((p) => `<option value="${p.id}">[${p.zona}] ${p.nombre} (${p.tipo})</option>`)
      .join('');
    if (prevVal && puestosZona.some((p) => p.id === prevVal)) {
      genSel.value = prevVal;
    }
    renderGeneradorCiclosInputs();
  }

  function renderGeneradorCiclosInputs() {
    const data = ViseStorage.loadData();
    const puestoId = document.getElementById('gen-puesto').value;
    const modo = document.getElementById('gen-modo-ciclo').value;
    const container = document.getElementById('gen-ciclos-container');

    if (!puestoId) {
      container.innerHTML = '<p style="margin-top:10px; font-size:0.85rem;">Cree primero un puesto en esta zona.</p>';
      return;
    }

    const puesto = data.puestos.find((p) => p.id === puestoId);
    const colabs = ViseStorage.sortColaboradoresByColor(
      data.colaboradores.filter((c) => c.puestoId === puestoId && c.estado === 'ACTIVO')
    );

    if (modo === 'CONTINUAR') {
      container.innerHTML = `<p style="margin-top:10px; font-size:0.85rem; color:#1e3a8a;"><strong>Modo Continuidad:</strong> El sistema detectará en qué día del ciclo terminó cada colaborador al cierre de la quincena anterior y continuará la secuencia automáticamente.</p>`;
      return;
    }

    if (colabs.length === 0) {
      container.innerHTML = `<p style="margin-top:10px; font-size:0.85rem;">Este puesto no tiene colaboradores activos asignados.</p>`;
      return;
    }

    const cicloOpts =
      puesto && puesto.tipo === '5x2'
        ? `
          <option value="0">Día 1 (Turno Día)</option>
          <option value="1">Día 2 (Turno Día)</option>
          <option value="2">Día 3 (Turno Día)</option>
          <option value="3">Día 4 (Turno Día)</option>
          <option value="4">Día 5 (Turno Día)</option>
          <option value="5">Día 6 (Descanso)</option>
          <option value="6">Día 7 (Descanso)</option>
        `
        : `
          <option value="0">Día 1 (1er Turno Día 06:00-18:00)</option>
          <option value="1">Día 2 (2do Turno Día 06:00-18:00)</option>
          <option value="2">Día 3 (1er Turno Noche 18:00-06:00)</option>
          <option value="3">Día 4 (2do Turno Noche 18:00-06:00)</option>
          <option value="4">Día 5 (1er Descanso)</option>
          <option value="5">Día 6 (2do Descanso)</option>
        `;

    container.innerHTML = `
      <div class="form-grid" style="margin-top:12px;">
        ${colabs
          .map(
            (c) => `
            <div class="form-group">
              <label>${c.nombre} (${c.color.toUpperCase()})</label>
              <select class="gen-colab-start" data-cc="${c.cc}">
                ${cicloOpts}
              </select>
            </div>`
          )
          .join('')}
      </div>`;
  }

  // ==================== TAB 4: NOVEDADES (REGISTRO, EDICIÓN Y FILTRO POR QUINCENA) ====================
  function renderNovedadesTab() {
    initHistNovSelectors();
    const data = ViseStorage.loadData();
    const puestosVisibles =
      currentSession.rol === 'COORDINADOR'
        ? data.puestos
        : data.puestos.filter((p) => p.zona === currentSession.zona);
    const puestosIdsVisibles = new Set(puestosVisibles.map((p) => p.id));

    const colabs = data.colaboradores
      .filter((c) => puestosIdsVisibles.has(c.puestoId) && c.estado === 'ACTIVO')
      .sort((a, b) => a.nombre.localeCompare(b.nombre));

    document.getElementById('nov-cc').innerHTML =
      `<option value="">-- Seleccione colaborador --</option>` +
      colabs
        .map((c) => {
          const p = data.puestos.find((x) => x.id === c.puestoId);
          return `<option value="${c.cc}">${c.nombre} (${c.cc}) - ${p ? p.nombre : ''}</option>`;
        })
        .join('');

    // Calcular rango de fechas de la quincena seleccionada en el historial (por defecto quincena actual)
    let filterStartIso = '';
    let filterEndIso = '';
    if (histNovQuincena === 'TODAS') {
      const q1 = ColombiaHolidays.getQuincenaDates(histNovYear, histNovMonth, 1);
      const q2 = ColombiaHolidays.getQuincenaDates(histNovYear, histNovMonth, 2);
      filterStartIso = q1[0].iso;
      filterEndIso = q2[q2.length - 1].iso;
    } else {
      const qDates = ColombiaHolidays.getQuincenaDates(
        histNovYear,
        histNovMonth,
        Number(histNovQuincena)
      );
      filterStartIso = qDates[0].iso;
      filterEndIso = qDates[qDates.length - 1].iso;
    }

    const novedadesVisibles = data.novedades.filter(
      (n) =>
        puestosIdsVisibles.has(n.puestoId) &&
        n.fechaInicio <= filterEndIso &&
        n.fechaFin >= filterStartIso
    );

    document.getElementById('tbody-historial-novedades').innerHTML =
      novedadesVisibles.length === 0
        ? `<tr><td colspan="8">No hay novedades registradas en la quincena seleccionada.</td></tr>`
        : novedadesVisibles
            .map((n) => {
              const p = data.puestos.find((x) => x.id === n.puestoId);
              const rango =
                n.fechaInicio === n.fechaFin
                  ? ColombiaHolidays.formatDDMMYYYY(n.fechaInicio)
                  : `${ColombiaHolidays.formatDDMMYYYY(n.fechaInicio)} - ${ColombiaHolidays.formatDDMMYYYY(n.fechaFin)}`;
              return `
                <tr>
                  <td><strong>${rango}</strong></td>
                  <td><strong>${n.turno || 'Según malla'}</strong></td>
                  <td>${p ? `[${p.zona}] ${p.nombre}` : ''}</td>
                  <td>${n.cc}</td>
                  <td>${n.nombre}</td>
                  <td><strong>${n.tipo}</strong></td>
                  <td>${n.observacion || '<em>Sin observación</em>'}</td>
                  <td style="white-space:nowrap;">
                    <button type="button" class="btn btn-primary btn-sm btn-edit-nov" data-id="${n.id}">
                      <i class="fa-solid fa-pen"></i> Editar
                    </button>
                    <button type="button" class="btn btn-danger btn-sm btn-del-nov" data-id="${n.id}">
                      <i class="fa-solid fa-trash"></i> Borrar
                    </button>
                  </td>
                </tr>`;
            })
            .join('');

    document.querySelectorAll('.btn-edit-nov').forEach((btn) => {
      btn.addEventListener('click', () => {
        openEditNovedadModal(btn.dataset.id);
      });
    });

    document.querySelectorAll('.btn-del-nov').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!confirm('¿Eliminar esta novedad y restaurar los turnos afectados?')) return;
        ViseStorage.deleteNovedad(btn.dataset.id);
        refreshAllViews();
      });
    });
  }

  function openEditNovedadModal(novId) {
    const data = ViseStorage.loadData();
    const nov = data.novedades.find((n) => n.id === novId);
    if (!nov) return;

    const modalEl = document.getElementById('modal-edit-novedad');
    if (!modalEl) {
      alert('No se encontró el modal de edición de novedades en index.html (#modal-edit-novedad).');
      return;
    }

    document.getElementById('edit-nov-id').value = nov.id;
    const labelEl = document.getElementById('edit-nov-colab-label');
    if (labelEl) labelEl.textContent = `Colaborador: ${nov.nombre} (CC: ${nov.cc})`;
    document.getElementById('edit-nov-tipo').value = nov.tipo;
    document.getElementById('edit-nov-turno').value =
      nov.turno === '06:00 - 18:00' || nov.turno === '18:00 - 06:00' ? nov.turno : 'AUTO';
    document.getElementById('edit-nov-fecha-inicio').value = nov.fechaInicio;
    document.getElementById('edit-nov-fecha-fin').value = nov.fechaFin;
    document.getElementById('edit-nov-observacion').value = nov.observacion || '';

    modalEl.classList.remove('hidden');
  }

  // ==================== TAB 5: REPORTE INDIVIDUAL ====================
  function renderIndividualTab() {
    const data = ViseStorage.loadData();
    const puestosVisibles =
      currentSession.rol === 'COORDINADOR'
        ? data.puestos
        : data.puestos.filter((p) => p.zona === currentSession.zona);
    const puestosIds = new Set(puestosVisibles.map((p) => p.id));

    const colabs = data.colaboradores
      .filter((c) => puestosIds.has(c.puestoId))
      .sort((a, b) => a.nombre.localeCompare(b.nombre));

    const sel = document.getElementById('ind-colaborador');
    const prev = sel.value;
    sel.innerHTML = colabs
      .map((c) => `<option value="${c.cc}">${c.nombre} (${c.cc})</option>`)
      .join('');
    if (prev && colabs.some((c) => c.cc === prev)) {
      sel.value = prev;
    }

    const cc = sel.value;
    const quincenaMode = document.getElementById('ind-quincena').value;
    const target = document.getElementById('individual-calendar-printable');

    if (!cc) {
      target.innerHTML = '<p>Seleccione un colaborador para visualizar su calendario.</p>';
      return;
    }

    const { colab, dates, eventosPorFecha } = ViseReports.getEmpleadoCalendarioData(
      data,
      cc,
      currentYear,
      currentMonth,
      quincenaMode
    );
    if (!colab) return;

    const firstParts = dates[0].iso.split('-').map(Number);
    const firstDay = new Date(firstParts[0], firstParts[1] - 1, firstParts[2]).getDay();
    const offset = firstDay === 0 ? 6 : firstDay - 1;

    let cellsHtml = '';
    for (let i = 0; i < offset; i++) {
      cellsHtml += `<div class="ind-cal-cell empty-pad"></div>`;
    }

    dates.forEach((dObj) => {
      const evs = eventosPorFecha[dObj.iso] || [];
      const badges =
        evs.length === 0
          ? `<span class="cal-badge cal-turno-descanso">SIN PROGRAMACIÓN</span>`
          : evs
              .map(
                (e) =>
                  `<div class="cal-badge ${e.cssClass}">${e.texto}${e.puesto ? `<br><small>${e.puesto}</small>` : ''}</div>`
              )
              .join('');

      cellsHtml += `
        <div class="ind-cal-cell">
          <div class="ind-cal-num ${dObj.isRed ? 'text-holiday-red' : ''}">${dObj.dayNumber}</div>
          ${badges}
        </div>`;
    });

    target.innerHTML = `
      <div class="ind-cal-header">
        <div>
          <strong>${colab.nombre}</strong> · CC: ${colab.cc} · ${colab.cargo}
        </div>
        <div>Periodo: ${dates[0].formatted} al ${dates[dates.length - 1].formatted}</div>
      </div>
      <div class="ind-cal-grid">
        <div class="ind-cal-dayname">LUNES</div>
        <div class="ind-cal-dayname">MARTES</div>
        <div class="ind-cal-dayname">MIÉRCOLES</div>
        <div class="ind-cal-dayname">JUEVES</div>
        <div class="ind-cal-dayname">VIERNES</div>
        <div class="ind-cal-dayname">SÁBADO</div>
        <div class="ind-cal-dayname text-holiday-red">DOMINGO</div>
        ${cellsHtml}
      </div>`;
  }

  // ==================== REPORTES OPERATIVOS WHATSAPP (3 TARJETAS) ====================
  function getTodayLocalIso() {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  function normTexto(str) {
    return (str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase();
  }

  function formatNombrePropio(nombre) {
    if (!nombre) return '';
    return nombre
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .map((palabra) => palabra.charAt(0).toUpperCase() + palabra.slice(1))
      .join(' ');
  }

  function getNombreColaboradorEnCelda(data, cell) {
    if (!cell || cell.estado === 'VACIO' || cell.estado === 'NO_PRESTADO') {
      return 'Sin asignar';
    }
    if (cell.estado === 'DISPONIBLE') {
      return formatNombrePropio(cell.dispNombre || 'Disponible asignado');
    }
    const colab = data.colaboradores.find((c) => c.cc === cell.cc);
    return colab ? formatNombrePropio(colab.nombre) : 'Sin asignar';
  }

  function buscarAsignadoPorNombrePuesto(data, zona, nombresPosibles, isoDate, franja, opciones = {}) {
    const candidatos = nombresPosibles.map(normTexto);
    const puestosZona = data.puestos.filter((p) => p.zona === zona);

    const filtrados = puestosZona.filter((p) => {
      const n = normTexto(p.nombre);
      if (opciones.soloCC) {
        return (
          !n.includes('porteria') &&
          (n.startsWith('cc ') || n.startsWith('cc-') || n.includes('centro') || candidatos.includes(n))
        );
      }
      if (opciones.excluirCC) {
        return !n.startsWith('cc ') && !n.startsWith('cc-') && !n.includes('centro');
      }
      return true;
    });

    const puesto =
      filtrados.find((p) => candidatos.includes(normTexto(p.nombre))) ||
      filtrados.find((p) =>
        candidatos.some((cand) => normTexto(p.nombre).includes(cand))
      );

    if (!puesto) return 'Sin asignar';
    const cell = data.turnos?.[puesto.id]?.[isoDate]?.[franja];
    return getNombreColaboradorEnCelda(data, cell);
  }

  function buscarSupervisorPorZona(data, zona, isoDate, franja) {
    const puestosZona = data.puestos.filter((p) => p.zona === zona);
    const puestoSup = puestosZona.find((p) => normTexto(p.nombre).includes('supervisor'));
    if (puestoSup) {
      const cell = data.turnos?.[puestoSup.id]?.[isoDate]?.[franja];
      const nombre = getNombreColaboradorEnCelda(data, cell);
      if (nombre !== 'Sin asignar') return nombre;
    }
    const supColabs = data.colaboradores.filter((c) => c.cargo === 'Supervisor');
    for (const p of puestosZona) {
      const cell = data.turnos?.[p.id]?.[isoDate]?.[franja];
      if (!cell) continue;
      if ((cell.estado === 'TITULAR' || cell.estado === 'ADICIONAL' || cell.estado === 'BACKUP') && cell.cc) {
        const match = supColabs.find((s) => s.cc === cell.cc);
        if (match) return formatNombrePropio(match.nombre);
      }
      if (cell.estado === 'DISPONIBLE' && cell.dispCC) {
        const match = supColabs.find((s) => s.cc === cell.dispCC);
        if (match) return formatNombrePropio(match.nombre);
      }
    }
    return 'Sin asignar';
  }

  function buildReportePersonalEnServicio(data, zona, refDateIso, jornadaMode) {
    const now = new Date();
    const mins = now.getHours() * 60 + now.getMinutes();
    const todayIso = getTodayLocalIso();

    let targetIso = refDateIso || todayIso;
    let franja = jornadaMode;

    if (jornadaMode === 'AUTO') {
      if (mins >= 240 && mins < 960) {
        franja = '06:00 - 18:00';
      } else {
        franja = '18:00 - 06:00';
        if (mins < 240 && targetIso === todayIso) {
          targetIso = ColombiaHolidays.addDaysIso(targetIso, -1);
        }
      }
    }

    const esNocturno = franja === '18:00 - 06:00';
    const saludo = esNocturno
      ? '*Buenas tardes, a la hora se reporta dispositivo de vigilancia y seguridad Sunshine Bouquet, personal asignado en servicio nocturno.*'
      : '*Buenos días, a la hora se reporta dispositivo de vigilancia y seguridad Sunshine Bouquet, personal asignado en servicio diurno.*';

    const supervisor = buscarSupervisorPorZona(data, zona, targetIso, franja);

    if (zona === ZONA_NEMOCON) {
      const p1 = buscarAsignadoPorNombrePuesto(data, zona, ['Portería #1', 'Porteria 1', 'Portería 1'], targetIso, franja, { excluirCC: true });
      const p3 = buscarAsignadoPorNombrePuesto(data, zona, ['Portería #3', 'Porteria 3', 'Portería 3'], targetIso, franja, { excluirCC: true });
      const astral = buscarAsignadoPorNombrePuesto(data, zona, ['Astral'], targetIso, franja, { excluirCC: true });
      const staCatalina = buscarAsignadoPorNombrePuesto(data, zona, ['Santa Catalina'], targetIso, franja, { excluirCC: true });

      const ccSantaMaria = buscarAsignadoPorNombrePuesto(data, zona, ['CC Santa María', 'CC Santa Maria', 'Santa María', 'Santa Maria'], targetIso, franja, { soloCC: true });
      const ccBetania = buscarAsignadoPorNombrePuesto(data, zona, ['CC Betania', 'Betania'], targetIso, franja, { soloCC: true });
      const ccCerezo = buscarAsignadoPorNombrePuesto(data, zona, ['CC El Cerezo', 'El Cerezo'], targetIso, franja, { soloCC: true });
      const ccKimbaya = buscarAsignadoPorNombrePuesto(data, zona, ['CC Kimbaya', 'Kimbaya'], targetIso, franja, { soloCC: true });
      const ccSanMarino = buscarAsignadoPorNombrePuesto(data, zona, ['CC San Marino', 'San Marino'], targetIso, franja, { soloCC: true });
      const ccPradera = buscarAsignadoPorNombrePuesto(data, zona, ['CC La Pradera', 'La Pradera'], targetIso, franja, { soloCC: true });
      const ccBouquetera = buscarAsignadoPorNombrePuesto(data, zona, ['CC Bouquetera', 'Bouquetera'], targetIso, franja, { soloCC: true });

      return [
        `*${ColombiaHolidays.formatDDMMYYYY(targetIso)}*`,
        '',
        saludo,
        '',
        '*✳️Santa María:*',
        '',
        `*Portería #️⃣1:* ${p1}.`,
        '',
        `*Portería  #️⃣3:* ${p3}.`,
        '',
        `*Astral:* ${astral}.`,
        '',
        `*Santa Catalina:* ${staCatalina}.`,
        '',
        '*✳️Centros de control*',
        '',
        `*Santa María:* ${ccSantaMaria}.`,
        '',
        `*Betania:* ${ccBetania}.`,
        '',
        `*El Cerezo:* ${ccCerezo}.`,
        '',
        `*Kimbaya:* ${ccKimbaya}.`,
        '',
        `*San Marino:* ${ccSanMarino}.`,
        '',
        `*La Pradera:* ${ccPradera}.`,
        '',
        `*Bouquetera:* ${ccBouquetera}.`,
        '',
        `*Supervisor:* ${supervisor}.`,
      ].join('\n');
    }

    const puestosOperativos = data.puestos.filter(
      (p) =>
        p.zona === zona &&
        p.tipo !== 'BACKUP' &&
        !normTexto(p.nombre).includes('supervisor')
    );

    const lineasPuestos =
      puestosOperativos.length === 0
        ? ['Sin puestos registrados en esta zona.']
        : puestosOperativos.map((p) => {
            const cell = data.turnos?.[p.id]?.[targetIso]?.[franja];
            const asignado = getNombreColaboradorEnCelda(data, cell);
            return `*${formatNombrePropio(p.nombre)}:* ${asignado}.`;
          });

    return [
      `*${ColombiaHolidays.formatDDMMYYYY(targetIso)}*`,
      '',
      saludo,
      '',
      `*✳️Zona ${formatNombrePropio(zona)}:*`,
      '',
      ...lineasPuestos.flatMap((line) => [line, '']),
      `*Supervisor:* ${supervisor}.`,
    ].join('\n');
  }

  function buildReporteCambioSupervisores(data, zona, refDateIso, relevoMode) {
    const now = new Date();
    const mins = now.getHours() * 60 + now.getMinutes();
    const todayIso = getTodayLocalIso();
    const targetIso = refDateIso || todayIso;

    const horaRelevo =
      relevoMode === 'AUTO'
        ? mins >= 240 && mins < 960
          ? '05:30'
          : '17:30'
        : relevoMode;

    let saliente = 'Sin asignar';
    let entrante = 'Sin asignar';

    if (horaRelevo === '05:30') {
      const prevIso = ColombiaHolidays.addDaysIso(targetIso, -1);
      saliente = buscarSupervisorPorZona(data, zona, prevIso, '18:00 - 06:00');
      entrante = buscarSupervisorPorZona(data, zona, targetIso, '06:00 - 18:00');
    } else {
      saliente = buscarSupervisorPorZona(data, zona, targetIso, '06:00 - 18:00');
      entrante = buscarSupervisorPorZona(data, zona, targetIso, '18:00 - 06:00');
    }

    const ubicacionTexto =
      zona === ZONA_NEMOCON ? 'Finca Santa María' : `Zona ${formatNombrePropio(zona)}`;
    const zonaActividadTexto =
      zona === ZONA_NEMOCON ? 'Nemocón -  Suesca y CC' : formatNombrePropio(zona);

    return [
      `*${ColombiaHolidays.formatDDMMYYYY(targetIso)}*`,
      '',
      `*${horaRelevo}*`,
      '',
      `*Ubicación:* ${ubicacionTexto}`,
      '',
      '*Actividades realizadas:*',
      `*Se realiza el respectivo cambio de turno de supervisores zona ${zonaActividadTexto}.*`,
      '',
      `*➡️SALIENTE:* ${saliente}`,
      '',
      `*⬅️ENTRANTE:* ${entrante}`,
      '',
      '*Enterado de consignas y novedades del servicio.*',
    ].join('\n');
  }

  function buildReporteOMTSiguienteTurno(data, refDateIso, jornadaMode = 'AUTO') {
    const now = new Date();
    const mins = now.getHours() * 60 + now.getMinutes();
    const todayIso = getTodayLocalIso();

    let targetIso = refDateIso || todayIso;
    let franja = jornadaMode;
    let statusBadge = 'Modo manual seleccionado';

    if (jornadaMode === 'AUTO') {
      if (mins >= 240 && mins < 960) {
        franja = '06:00 - 18:00';
        statusBadge = 'Actualizado 2h antes (04:00) · Servicio Diurno (06:00 - 18:00)';
      } else if (mins >= 960) {
        franja = '18:00 - 06:00';
        statusBadge = 'Actualizado 2h antes (16:00) · Servicio Nocturno (18:00 - 06:00)';
      } else {
        if (targetIso === todayIso) {
          targetIso = ColombiaHolidays.addDaysIso(targetIso, -1);
        }
        franja = '18:00 - 06:00';
        statusBadge = 'Turno nocturno vigente · Cambia a diurno a las 04:00';
      }
    } else {
      statusBadge =
        franja === '06:00 - 18:00'
          ? 'Vista manual · Servicio Diurno (06:00 - 18:00)'
          : 'Vista manual · Servicio Nocturno (18:00 - 06:00)';
    }

    const esNocturno = franja === '18:00 - 06:00';
    const saludo = esNocturno
      ? '*Buenas tardes, reporto personal asignado en Centros de Control Sunshine Bouquet servicio nocturno.*'
      : '*Buenos días, reporto personal asignado en Centros de Control Sunshine Bouquet servicio diurno.*';

    const ccSantaMaria = buscarAsignadoPorNombrePuesto(data, ZONA_NEMOCON, ['CC Santa María', 'CC Santa Maria', 'Santa María', 'Santa Maria'], targetIso, franja, { soloCC: true });
    const ccBetania = buscarAsignadoPorNombrePuesto(data, ZONA_NEMOCON, ['CC Betania', 'Betania'], targetIso, franja, { soloCC: true });
    const ccCerezo = buscarAsignadoPorNombrePuesto(data, ZONA_NEMOCON, ['CC El Cerezo', 'El Cerezo'], targetIso, franja, { soloCC: true });
    const ccKimbaya = buscarAsignadoPorNombrePuesto(data, ZONA_NEMOCON, ['CC Kimbaya', 'Kimbaya'], targetIso, franja, { soloCC: true });
    const ccSanMarino = buscarAsignadoPorNombrePuesto(data, ZONA_NEMOCON, ['CC San Marino', 'San Marino'], targetIso, franja, { soloCC: true });
    const ccPradera = buscarAsignadoPorNombrePuesto(data, ZONA_NEMOCON, ['CC La Pradera', 'La Pradera'], targetIso, franja, { soloCC: true });
    const ccBouquetera = buscarAsignadoPorNombrePuesto(data, ZONA_NEMOCON, ['CC Bouquetera', 'Bouquetera'], targetIso, franja, { soloCC: true });

    const text = [
      `*${ColombiaHolidays.formatDDMMYYYY(targetIso)}*`,
      '',
      saludo,
      '',
      `*Santa María:* ${ccSantaMaria}.`,
      '',
      `*Betania:* ${ccBetania}.`,
      '',
      `*El Cerezo:* ${ccCerezo}.`,
      '',
      `*Kimbaya:* ${ccKimbaya}.`,
      '',
      `*San Marino:* ${ccSanMarino}.`,
      '',
      `*La Pradera:* ${ccPradera}.`,
      '',
      `*Bouquetera:* ${ccBouquetera}.`,
    ].join('\n');

    return { text, statusBadge };
  }

  function renderReportesTab() {
    const data = ViseStorage.loadData();
    const zonaReporte =
      currentSession && currentSession.rol === 'SUPERVISOR' ? currentSession.zona : activeZona;

    const refInput = document.getElementById('rep-fecha-ref');
    if (refInput && !refInput.value) {
      refInput.value = getTodayLocalIso();
    }
    const refDateIso = refInput && refInput.value ? refInput.value : getTodayLocalIso();

    const cardOmt = document.getElementById('card-reporte-omt');
    if (cardOmt) {
      if (zonaReporte !== ZONA_NEMOCON) {
        cardOmt.classList.add('hidden');
      } else {
        cardOmt.classList.remove('hidden');
      }
    }

    const servicioJornada = document.getElementById('rep-servicio-jornada')?.value || 'AUTO';
    const omtJornada = document.getElementById('rep-omt-jornada')?.value || 'AUTO';
    const relevoMode = document.getElementById('rep-sup-relevo')?.value || 'AUTO';

    const elServicio = document.getElementById('rep-text-servicio');
    if (elServicio) {
      elServicio.textContent = buildReportePersonalEnServicio(data, zonaReporte, refDateIso, servicioJornada);
    }

    const omtRes = buildReporteOMTSiguienteTurno(data, refDateIso, omtJornada);
    const elOmt = document.getElementById('rep-text-omt');
    if (elOmt) {
      elOmt.textContent = omtRes.text;
    }
    const elOmtBadge = document.getElementById('rep-omt-status-badge');
    if (elOmtBadge) {
      elOmtBadge.textContent = omtRes.statusBadge;
    }

    const elSup = document.getElementById('rep-text-supervisores');
    if (elSup) {
      elSup.textContent = buildReporteCambioSupervisores(data, zonaReporte, refDateIso, relevoMode);
    }
  }

  // ==================== EVENTOS E INICIALIZACIÓN ====================
  function bindEvents() {
    document.getElementById('login-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = document.getElementById('login-error');
      const submitBtn =
        document.getElementById('btn-login-submit') ||
        e.target.querySelector('button[type="submit"]');
      errBox.classList.add('hidden');
      if (submitBtn) submitBtn.disabled = true;

      try {
        const emailVal = document.getElementById('login-user').value;
        const passVal = document.getElementById('login-pass').value;
        const session = await ViseStorage.login(emailVal, passVal);
        document.getElementById('login-pass').value = '';
        applySessionUI(session);
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove('hidden');
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });

    document.getElementById('btn-logout')?.addEventListener('click', async () => {
      await ViseStorage.logout();
      location.reload();
    });

    document.querySelectorAll('.zone-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.zone-tab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        activeZona = tab.dataset.zona;
        highlightedCC = null;
        if (currentSession.rol === 'COORDINADOR') {
          document.getElementById('puesto-zona').value = activeZona;
        }
        refreshAllViews();
      });
    });

    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.nav-tab').forEach((b) => b.classList.remove('active'));
        document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
        if (btn.dataset.tab === 'reportes') {
          renderReportesTab();
        }
      });
    });

    document.getElementById('filter-year').addEventListener('change', (e) => {
      currentYear = Number(e.target.value);
      refreshAllViews();
    });
    document.getElementById('filter-month').addEventListener('change', (e) => {
      currentMonth = Number(e.target.value);
      refreshAllViews();
    });
    document.getElementById('filter-quincena').addEventListener('change', (e) => {
      currentQuincena = Number(e.target.value);
      refreshAllViews();
    });

    document.getElementById('btn-current-quincena')?.addEventListener('click', () => {
      const cur = new Date();
      currentYear = cur.getFullYear();
      currentMonth = cur.getMonth();
      currentQuincena = cur.getDate() <= 15 ? 1 : 2;
      document.getElementById('filter-year').value = currentYear;
      document.getElementById('filter-month').value = currentMonth;
      document.getElementById('filter-quincena').value = currentQuincena;
      refreshAllViews();
    });

    document.getElementById('btn-clear-highlight').addEventListener('click', () => {
      highlightedCC = null;
      applyColabHighlight();
    });

    document.getElementById('btn-export-excel-general').addEventListener('click', () => {
      const data = ViseStorage.loadData();
      ViseReports.exportarQuincenaExcel(
        data,
        currentYear,
        currentMonth,
        currentQuincena,
        activeZona
      );
    });

    document.getElementById('form-puesto').addEventListener('submit', (e) => {
      e.preventDefault();
      try {
        ViseStorage.savePuesto({
          id: document.getElementById('puesto-edit-id').value,
          zona: document.getElementById('puesto-zona').value,
          codigo: document.getElementById('puesto-codigo').value,
          nombre: document.getElementById('puesto-nombre').value,
          tipo: document.getElementById('puesto-tipo').value,
        });
        e.target.reset();
        document.getElementById('puesto-edit-id').value = '';
        document.getElementById('puesto-form-title').textContent = 'Crear Puesto Operativo';
        document.getElementById('btn-cancel-edit-puesto').classList.add('hidden');
        document.getElementById('puesto-zona').value = activeZona;
        refreshAllViews();
      } catch (err) {
        alert(err.message);
      }
    });

    document.getElementById('btn-cancel-edit-puesto').addEventListener('click', () => {
      document.getElementById('form-puesto').reset();
      document.getElementById('puesto-edit-id').value = '';
      document.getElementById('puesto-form-title').textContent = 'Crear Puesto Operativo';
      document.getElementById('btn-cancel-edit-puesto').classList.add('hidden');
      document.getElementById('puesto-zona').value = activeZona;
    });

    // Cambiar paleta de colores dinámicamente si el puesto elegido es BACKUP vs Regular
    document.getElementById('colab-puesto')?.addEventListener('change', () => {
      syncColabColorOptions();
    });

    document.getElementById('form-colaborador')?.addEventListener('submit', (e) => {
      e.preventDefault();
      try {
        const editId = document.getElementById('colab-edit-id')?.value || '';
        const ingresoEl =
          document.getElementById('colab-ingreso') || document.getElementById('colab-fecha-ingreso');
        const payload = {
          id: editId || undefined,
          cc: document.getElementById('colab-cc').value.trim(),
          nombre: document.getElementById('colab-nombre').value.trim(),
          cargo: document.getElementById('colab-cargo').value,
          puestoId: document.getElementById('colab-puesto').value,
          color: document.getElementById('colab-color').value,
          fechaIngreso: ingresoEl ? ingresoEl.value : '',
        };

        ViseStorage.addColaborador(payload);

        e.target.reset();
        if (document.getElementById('colab-edit-id')) document.getElementById('colab-edit-id').value = '';
        const titleEl = document.getElementById('colab-form-title');
        if (titleEl) titleEl.textContent = 'Registrar Colaborador';
        const cancelBtn =
          document.getElementById('btn-cancel-edit-colab') || document.getElementById('btn-cancel-colab');
        if (cancelBtn) cancelBtn.classList.add('hidden');
        refreshAllViews();
      } catch (err) {
        alert(err.message);
      }
    });

    const cancelColabBtn =
      document.getElementById('btn-cancel-edit-colab') || document.getElementById('btn-cancel-colab');
    cancelColabBtn?.addEventListener('click', () => {
      document.getElementById('form-colaborador')?.reset();
      if (document.getElementById('colab-edit-id')) document.getElementById('colab-edit-id').value = '';
      const titleEl = document.getElementById('colab-form-title');
      if (titleEl) titleEl.textContent = 'Registrar Colaborador';
      cancelColabBtn.classList.add('hidden');
      syncColabColorOptions();
    });

    document.getElementById('swap-puesto').addEventListener('change', syncSwapColaboradoresSelects);
    document.getElementById('form-swap-tripleta').addEventListener('submit', (e) => {
      e.preventDefault();
      try {
        ViseStorage.intercambiarTripletaColaboradores(
          document.getElementById('swap-puesto').value,
          document.getElementById('swap-colab-a').value,
          document.getElementById('swap-colab-b').value
        );
        refreshAllViews();
        alert('Tripleta / color intercambiado correctamente.');
      } catch (err) {
        alert(err.message);
      }
    });

    document.getElementById('gen-puesto').addEventListener('change', renderGeneradorCiclosInputs);
    document.getElementById('gen-modo-ciclo').addEventListener('change', renderGeneradorCiclosInputs);
    document.getElementById('btn-generar-malla').addEventListener('click', () => {
      const puestoId = document.getElementById('gen-puesto').value;
      if (!puestoId) return;

      const genYear = Number(document.getElementById('gen-year')?.value || currentYear);
      const genMonth = Number(document.getElementById('gen-month')?.value ?? currentMonth);
      const genQuincena = Number(document.getElementById('gen-quincena')?.value || currentQuincena);
      const modo = document.getElementById('gen-modo-ciclo').value;

      try {
        const data = ViseStorage.loadData();
        const puesto = data.puestos.find((p) => p.id === puestoId);
        const startOffsetsMap = {};

        if (modo === 'MANUAL') {
          const customStarts = {};
          document.querySelectorAll('.gen-colab-start').forEach((sel) => {
            customStarts[sel.dataset.cc] = Number(sel.value);
          });
          data.colaboradores
            .filter((c) => c.puestoId === puestoId && c.estado === 'ACTIVO')
            .forEach((c) => {
              if (customStarts[c.cc] !== undefined) {
                startOffsetsMap[c.id] = customStarts[c.cc];
              }
            });
        }

        ViseScheduler.generarProgramacionAutomatica(
          puestoId,
          genYear,
          genMonth,
          genQuincena,
          puesto ? puesto.tipo : '2x2x2',
          startOffsetsMap,
          modo === 'CONTINUAR'
        );

        currentYear = genYear;
        currentMonth = genMonth;
        currentQuincena = genQuincena;
        document.getElementById('filter-year').value = String(currentYear);
        document.getElementById('filter-month').value = String(currentMonth);
        document.getElementById('filter-quincena').value = String(currentQuincena);

        refreshAllViews();
        alert('Programación generada exitosamente.');
      } catch (err) {
        alert(err.message);
      }
    });

    document.getElementById('edit-shift-estado').addEventListener('change', () => {
      syncShiftModalFields();
    });
    document.getElementById('edit-backup-puesto-sel')?.addEventListener('change', (e) => {
      const manualBox = document.getElementById('group-edit-backup-puesto-manual');
      if (manualBox) manualBox.classList.toggle('hidden', e.target.value !== 'MANUAL');
    });
    document.getElementById('btn-close-modal').addEventListener('click', () => {
      document.getElementById('modal-edit-shift').classList.add('hidden');
    });
    document.getElementById('btn-cancel-modal').addEventListener('click', () => {
      document.getElementById('modal-edit-shift').classList.add('hidden');
    });

    document.getElementById('form-edit-shift').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!editingShiftContext) return;
      const estado = document.getElementById('edit-shift-estado').value;
      const cc = document.getElementById('edit-shift-cc').value;

      if (estado === 'ADICIONAL' && cc) {
        const data = ViseStorage.loadData();
        const warn = ViseStorage.verificarContinuidadAdicional(
          data,
          cc,
          editingShiftContext.dateIso,
          editingShiftContext.franja
        );
        if (warn) {
          document.getElementById('adicional-continuity-msg').textContent = warn;
          document.getElementById('adicional-continuity-alert').classList.remove('hidden');
          document.getElementById('modal-default-actions').classList.add('hidden');
          return;
        }
      }
      commitShiftSave();
    });

    document.getElementById('btn-confirm-adicional-continuo').addEventListener('click', () => {
      commitShiftSave();
    });
    document.getElementById('btn-cancel-adicional-continuo').addEventListener('click', () => {
      document.getElementById('adicional-continuity-alert').classList.add('hidden');
      document.getElementById('modal-default-actions').classList.remove('hidden');
    });

    // Horario manual en Novedades (ej. Inducción con horario diferente)
    document.getElementById('nov-turno')?.addEventListener('change', (e) => {
      const box = document.getElementById('group-nov-horario-manual');
      if (box) box.classList.toggle('hidden', e.target.value !== 'MANUAL');
    });

    document.getElementById('form-novedad').addEventListener('submit', (e) => {
      e.preventDefault();
      try {
        const turnoSel = document.getElementById('nov-turno').value;
        const turnoFinal =
          turnoSel === 'MANUAL'
            ? `${document.getElementById('nov-hora-inicio').value} - ${document.getElementById('nov-hora-fin').value}`
            : turnoSel;

        const res = ViseStorage.registrarNovedad({
          cc: document.getElementById('nov-cc').value,
          tipo: document.getElementById('nov-tipo').value,
          turnoManual: turnoFinal,
          fechaInicio: document.getElementById('nov-fecha-inicio').value,
          fechaFin: document.getElementById('nov-fecha-fin').value,
          observacion: document.getElementById('nov-observacion').value,
        });
        e.target.reset();
        document.getElementById('group-nov-horario-manual')?.classList.add('hidden');
        refreshAllViews();
        alert(`Novedad registrada (${res.novedad.tipo}) y actualizada en la programación.`);
      } catch (err) {
        alert(err.message);
      }
    });

    // Filtros del Historial de Novedades por Quincena
    document.getElementById('hist-nov-year')?.addEventListener('change', (e) => {
      histNovYear = Number(e.target.value);
      renderNovedadesTab();
    });
    document.getElementById('hist-nov-month')?.addEventListener('change', (e) => {
      histNovMonth = Number(e.target.value);
      renderNovedadesTab();
    });
    document.getElementById('hist-nov-quincena')?.addEventListener('change', (e) => {
      histNovQuincena = e.target.value;
      renderNovedadesTab();
    });
    document.getElementById('btn-hist-nov-actual')?.addEventListener('click', () => {
      const now = new Date();
      histNovYear = now.getFullYear();
      histNovMonth = now.getMonth();
      histNovQuincena = String(now.getDate() <= 15 ? 1 : 2);
      document.getElementById('hist-nov-year').value = histNovYear;
      document.getElementById('hist-nov-month').value = histNovMonth;
      document.getElementById('hist-nov-quincena').value = histNovQuincena;
      renderNovedadesTab();
    });

    document.getElementById('btn-close-modal-nov')?.addEventListener('click', () => {
      document.getElementById('modal-edit-novedad')?.classList.add('hidden');
    });
    document.getElementById('btn-cancel-modal-nov')?.addEventListener('click', () => {
      document.getElementById('modal-edit-novedad')?.classList.add('hidden');
    });
    document.getElementById('form-edit-novedad')?.addEventListener('submit', (e) => {
      e.preventDefault();
      try {
        const novId = document.getElementById('edit-nov-id').value;
        const payload = {
          id: novId,
          tipo: document.getElementById('edit-nov-tipo').value,
          turnoManual: document.getElementById('edit-nov-turno').value,
          fechaInicio: document.getElementById('edit-nov-fecha-inicio').value,
          fechaFin: document.getElementById('edit-nov-fecha-fin').value,
          observacion: document.getElementById('edit-nov-observacion').value,
        };

        if (typeof ViseStorage.editarNovedad === 'function') {
          ViseStorage.editarNovedad(payload);
        } else {
          const data = ViseStorage.loadData();
          const orig = data.novedades.find((n) => n.id === novId);
          if (!orig) throw new Error('Novedad no encontrada.');
          ViseStorage.deleteNovedad(novId);
          ViseStorage.registrarNovedad({
            cc: orig.cc,
            ...payload,
          });
        }

        document.getElementById('modal-edit-novedad')?.classList.add('hidden');
        refreshAllViews();
        alert('Novedad actualizada correctamente.');
      } catch (err) {
        alert(err.message);
      }
    });

    // Modal de Adicional Manual (otras zonas / contratos)
    document.getElementById('btn-open-manual-adicional')?.addEventListener('click', () => {
      const data = ViseStorage.loadData();
      const colabSel = document.getElementById('man-adic-colab');
      const activos = data.colaboradores
        .filter((c) => c.estado === 'ACTIVO')
        .sort((a, b) => a.nombre.localeCompare(b.nombre));
      colabSel.innerHTML = activos
        .map((c) => `<option value="${c.cc}">${c.nombre} (${c.cc}) - ${c.cargo}</option>`)
        .join('');
      document.getElementById('man-adic-fecha').value = getLocalIsoDate();
      document.getElementById('modal-manual-adicional').classList.remove('hidden');
    });

    document.getElementById('btn-close-manual-adicional')?.addEventListener('click', () => {
      document.getElementById('modal-manual-adicional').classList.add('hidden');
    });
    document.getElementById('btn-cancel-manual-adicional')?.addEventListener('click', () => {
      document.getElementById('modal-manual-adicional').classList.add('hidden');
    });
    document.getElementById('man-adic-franja')?.addEventListener('change', (e) => {
      document
        .getElementById('group-man-adic-horario')
        ?.classList.toggle('hidden', e.target.value !== '');
    });

    document.getElementById('form-manual-adicional')?.addEventListener('submit', (e) => {
      e.preventDefault();
      try {
        ViseStorage.addManualAdicional({
          fecha: document.getElementById('man-adic-fecha').value,
          cc: document.getElementById('man-adic-colab').value,
          puestoNombre: document.getElementById('man-adic-puesto').value,
          franja: document.getElementById('man-adic-franja').value,
          horarioCustom: document.getElementById('man-adic-horario-custom').value,
          nota: document.getElementById('man-adic-nota').value,
        });
        e.target.reset();
        document.getElementById('group-man-adic-horario')?.classList.add('hidden');
        document.getElementById('modal-manual-adicional').classList.add('hidden');
        refreshAllViews();
        alert('Turno adicional manual registrado en el consolidado.');
      } catch (err) {
        alert(err.message);
      }
    });

    document.getElementById('ind-colaborador').addEventListener('change', renderIndividualTab);
    document.getElementById('ind-quincena').addEventListener('change', renderIndividualTab);
    document.getElementById('btn-export-ind-excel').addEventListener('click', () => {
      const cc = document.getElementById('ind-colaborador').value;
      if (!cc) return;
      ViseReports.exportarCalendarioIndividualExcel(
        ViseStorage.loadData(),
        cc,
        currentYear,
        currentMonth,
        document.getElementById('ind-quincena').value
      );
    });
    document.getElementById('btn-export-ind-pdf').addEventListener('click', () => {
      const cc = document.getElementById('ind-colaborador').value;
      if (!cc) return;
      ViseReports.exportarCalendarioIndividualPDF(
        cc,
        currentYear,
        currentMonth,
        document.getElementById('ind-quincena').value
      );
    });

    // Pestaña Reportes WhatsApp
    document.getElementById('rep-fecha-ref').addEventListener('change', renderReportesTab);
    document.getElementById('rep-servicio-jornada').addEventListener('change', renderReportesTab);
    document.getElementById('rep-omt-jornada').addEventListener('change', renderReportesTab);
    document.getElementById('rep-sup-relevo').addEventListener('change', renderReportesTab);
    document.getElementById('btn-refresh-reportes').addEventListener('click', renderReportesTab);

    document.querySelectorAll('.btn-copy-report').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const targetId = btn.dataset.target;
        const preEl = document.getElementById(targetId);
        if (!preEl) return;

        try {
          await navigator.clipboard.writeText(preEl.textContent);
          const span = btn.querySelector('span');
          const icon = btn.querySelector('i');
          btn.classList.add('copied');
          icon.className = 'fa-solid fa-check';
          span.textContent = '¡Copiado!';
          setTimeout(() => {
            btn.classList.remove('copied');
            icon.className = 'fa-regular fa-copy';
            span.textContent = 'Copiar';
          }, 1800);
        } catch {
          const range = document.createRange();
          range.selectNodeContents(preEl);
          const sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(range);
          document.execCommand('copy');
          sel.removeAllRanges();
        }
      });
    });
  }

  function init() {
    initPeriodSelectors();
    startClock();
    bindEvents();

    const existingSession = ViseStorage.getSession();
    if (existingSession) {
      applySessionUI(existingSession);
    }

    // Sincronización en tiempo real entre dispositivos (Firebase Auth + Realtime DB)
    if (typeof ViseStorage.initRealtimeSync === 'function') {
      ViseStorage.initRealtimeSync(
        () => {
          if (!currentSession || !ViseStorage.getSession()) return;
          const modalsOpen = [
            'modal-edit-shift',
            'modal-edit-novedad',
            'modal-manual-adicional',
          ].some((id) => {
            const el = document.getElementById(id);
            return el && !el.classList.contains('hidden');
          });
          if (modalsOpen) return;

          const activeTab = document.querySelector('.tab-panel.active')?.id;
          if (activeTab === 'tab-reportes') {
            renderReportesTab();
          } else if (activeTab === 'tab-individual') {
            renderIndividualTab();
          } else {
            renderDashboard();
          }
        },
        handleAuthLost
      );
    }
  }

  return { init };
})();

document.addEventListener('DOMContentLoaded', ViseApp.init);
