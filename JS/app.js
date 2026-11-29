/**
 * Controlador Principal de Interfaz (UI) — VISE LTDA
 */
document.addEventListener('DOMContentLoaded', () => {
  const now = new Date();
  const state = {
    currentUser: null,
    activeZone: 'SUBA',
    year: now.getFullYear(),
    month: now.getMonth(),
    quincena: now.getDate() <= 15 ? 1 : 2,
    highlightedCC: null,
    editingCell: null,
  };

  // ==================== LOADER Y RELOJ ====================
  function showLoader(msg = 'Procesando información operativa...') {
    document.getElementById('loader-text').textContent = msg;
    document.getElementById('global-loader').classList.remove('hidden');
  }

  function hideLoader() {
    setTimeout(() => {
      document.getElementById('global-loader').classList.add('hidden');
    }, 220);
  }

  function updateClock() {
    const d = new Date();
    const hora = d.getHours();
    let turnoTexto = 'TURNO DÍA (06:00-18:00)';
    if (hora >= 0 && hora < 6) {
      turnoTexto = 'TURNO NOCHE EN CURSO (Inició ayer 18:00 - Termina hoy 06:00)';
    } else if (hora >= 18) {
      turnoTexto = 'TURNO NOCHE EN CURSO (18:00 - 06:00)';
    }
    document.getElementById('current-clock').textContent = `${d.toLocaleDateString('es-CO')} ${d.toLocaleTimeString('es-CO')} | ${turnoTexto}`;
  }
  updateClock();
  setInterval(updateClock, 1000);

  // ==================== AUTENTICACIÓN Y SESIÓN ====================
  function applyAuthenticatedSession(user) {
    state.currentUser = user;
    state.activeZone = user.rol === 'SUPERVISOR' ? user.zona : ViseStorage.ZONAS[0];

    document.getElementById('auth-screen').classList.add('hidden');
    document.getElementById('app-shell').classList.remove('hidden');

    document.getElementById('user-session-badge').textContent = `${user.nombre} (${user.rol})`;
    document.getElementById('header-role-subtitle').textContent =
      user.rol === 'COORDINADOR'
        ? 'Coordinación Operativa General — Acceso Total a 3 Zonas'
        : `Supervisión Operativa — Zona Asignada: ${user.zona}`;

    // Ocultar Respaldo y Restaurar si el usuario no es COORDINADOR
    const isCoord = user.rol === 'COORDINADOR';
    const btnExport = document.getElementById('btn-backup-export');
    const inputImport = document.getElementById('input-backup-import');
    const btnImportContainer = inputImport ? inputImport.closest('label') || inputImport : null;

    if (btnExport) btnExport.classList.toggle('hidden', !isCoord);
    if (btnImportContainer) btnImportContainer.classList.toggle('hidden', !isCoord);

    renderZoneBar();
    renderDashboard();
  }

  const loginForm = document.getElementById('form-login');
  if (loginForm) {
    loginForm.reset();
  }

  document.getElementById('form-login').addEventListener('submit', (e) => {
    e.preventDefault();
    const errBox = document.getElementById('login-error');
    errBox.classList.add('hidden');
    try {
      const user = ViseStorage.authenticate(
        document.getElementById('login-username').value,
        document.getElementById('login-password').value
      );
      showLoader('Iniciando sesión segura...');
      applyAuthenticatedSession(user);
      hideLoader();
    } catch (err) {
      errBox.textContent = err.message;
      errBox.classList.remove('hidden');
    }
  });

  document.getElementById('btn-logout').addEventListener('click', () => {
    ViseStorage.logout();
    state.currentUser = null;
    document.getElementById('app-shell').classList.add('hidden');
    document.getElementById('auth-screen').classList.remove('hidden');
    document.getElementById('form-login').reset();
  });

  document.getElementById('btn-backup-export').addEventListener('click', () => {
    ViseStorage.exportBackupJSON();
  });

  document.getElementById('input-backup-import').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        ViseStorage.importBackupJSON(ev.target.result);
        alert('Respaldo restaurado correctamente.');
        renderDashboard();
      } catch (err) {
        alert(err.message);
      }
    };
    reader.readAsText(file);
  });

  // ==================== BARRA DE PESTAÑAS DE ZONAS ====================
  function renderZoneBar() {
    const container = document.getElementById('zone-tabs-container');
    const title = document.getElementById('zone-bar-title');

    if (state.currentUser.rol === 'COORDINADOR') {
      title.textContent = 'Seleccione Zona Operativa (Vista Coordinador):';
      container.innerHTML = ViseStorage.ZONAS.map(
        (z) => `
          <button type="button" class="zone-tab-btn ${state.activeZone === z ? 'active' : ''}" data-zone="${z}">
            <i class="fa-solid fa-location-crosshairs"></i> ${z}
          </button>`
      ).join('');

      container.querySelectorAll('.zone-tab-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.activeZone = btn.dataset.zone;
          state.highlightedCC = null;
          renderZoneBar();
          renderDashboard();
        });
      });
    } else {
      title.textContent = 'Zona Asignada al Supervisor:';
      container.innerHTML = `
        <span class="zone-locked-badge">
          <i class="fa-solid fa-lock"></i> ${state.activeZone}
        </span>`;
    }
  }

  function getVisiblePuestos(data, filterByActiveZone = true) {
    if (state.currentUser.rol === 'SUPERVISOR') {
      return data.puestos.filter((p) => p.zona === state.currentUser.zona);
    }
    if (filterByActiveZone) {
      return data.puestos.filter((p) => p.zona === state.activeZone);
    }
    return data.puestos;
  }

  // ==================== SELECTORES DE AÑO/MES/QUINCENA ====================
  function populateYearSelects() {
    const years = [state.year - 1, state.year, state.year + 1];
    ['filter-year', 'gen-year', 'rep-year'].forEach((id) => {
      const sel = document.getElementById(id);
      sel.innerHTML = years
        .map((y) => `<option value="${y}" ${y === state.year ? 'selected' : ''}>${y}</option>`)
        .join('');
    });

    ['filter-month', 'gen-month', 'rep-month'].forEach((id) => {
      document.getElementById(id).value = state.month;
    });
    ['filter-quincena', 'gen-quincena'].forEach((id) => {
      document.getElementById(id).value = state.quincena;
    });
    document.getElementById('rep-quincena').value = 'ALL';
  }
  populateYearSelects();

  // ==================== NAVEGACIÓN DE PESTAÑAS PRINCIPALES ====================
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      showLoader('Cargando módulo...');
      document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach((t) => t.classList.remove('active'));
      btn.classList.add('active');
      const targetId = btn.dataset.tab;
      document.getElementById(targetId).classList.add('active');

      if (targetId === 'tab-dashboard') renderDashboard();
      if (targetId === 'tab-personal') renderPersonalTab();
      if (targetId === 'tab-generador') renderGeneradorTab();
      if (targetId === 'tab-novedades') renderNovedadesTab();
      if (targetId === 'tab-reporte-individual') renderReporteIndividualTab();
      hideLoader();
    });
  });

  // ==================== FILTROS DE QUINCENA ====================
  function syncDashboardFilters() {
    state.year = Number(document.getElementById('filter-year').value);
    state.month = Number(document.getElementById('filter-month').value);
    state.quincena = Number(document.getElementById('filter-quincena').value);
    showLoader('Actualizando quincena...');
    renderDashboard();
    hideLoader();
  }

  ['filter-year', 'filter-month', 'filter-quincena'].forEach((id) => {
    document.getElementById(id).addEventListener('change', syncDashboardFilters);
  });

  document.getElementById('btn-current-quincena').addEventListener('click', () => {
    const cur = new Date();
    state.year = cur.getFullYear();
    state.month = cur.getMonth();
    state.quincena = cur.getDate() <= 15 ? 1 : 2;
    document.getElementById('filter-year').value = state.year;
    document.getElementById('filter-month').value = state.month;
    document.getElementById('filter-quincena').value = state.quincena;
    syncDashboardFilters();
  });

  document.getElementById('btn-export-excel-general').addEventListener('click', () => {
    showLoader('Generando archivo Excel con colores y formato...');
    ViseReports.exportarQuincenaExcel(
      ViseStorage.load(),
      state.year,
      state.month,
      state.quincena,
      state.activeZone
    );
    hideLoader();
  });

  // ==================== RESALTADO VISUAL DE COLABORADOR ====================
  function applyHighlight(cc) {
    state.highlightedCC = cc;
    const clearBtn = document.getElementById('btn-clear-highlight');
    const cells = document.querySelectorAll('.shift-cell');

    if (!cc) {
      clearBtn.classList.add('hidden');
      cells.forEach((c) => c.classList.remove('highlight-cc', 'dimmed-cc'));
      return;
    }

    clearBtn.classList.remove('hidden');
    cells.forEach((cell) => {
      if (cell.dataset.cc === cc) {
        cell.classList.add('highlight-cc');
        cell.classList.remove('dimmed-cc');
      } else {
        cell.classList.remove('highlight-cc');
        cell.classList.add('dimmed-cc');
      }
    });
  }

  document.getElementById('btn-clear-highlight').addEventListener('click', () => {
    applyHighlight(null);
  });

  // ==================== RENDERIZADO PANTALLA PRINCIPAL ====================
  function formatTipoPuestoBadge(tipo) {
    if (tipo === 'NO_CONVENCIONAL_12H') return 'PROGRAMACIÓN NO CONVENCIONAL (12 HORAS)';
    if (tipo === 'NO_CONVENCIONAL_CUSTOM') return 'PROGRAMACIÓN NO CONVENCIONAL (HORARIO VARIABLE)';
    return `ESQUEMA REGULAR ${tipo}`;
  }

  function renderDashboard() {
    if (!state.currentUser) return;
    const data = ViseStorage.load();
    const dates = ColombiaHolidays.getQuincenaDates(state.year, state.month, state.quincena);
    const puestosZona = getVisiblePuestos(data, true);

    // 1. Alerta de turnos vacíos (excluye Programación No Convencional y fila DESCANSO)
    const vacios = ViseScheduler.detectarTurnosVacios(data, dates, state.activeZone);
    const alertBox = document.getElementById('empty-shifts-alert');
    const alertList = document.getElementById('empty-shifts-list');
    if (vacios.length > 0) {
      alertBox.classList.remove('hidden');
      alertList.innerHTML =
        vacios
          .slice(0, 10)
          .map((v) => `<li><strong>${v.puesto}</strong> — Fecha: ${v.fecha} (${v.franja})</li>`)
          .join('') + (vacios.length > 10 ? `<li>... y ${vacios.length - 10} turnos vacíos más.</li>` : '');
    } else {
      alertBox.classList.add('hidden');
      alertList.innerHTML = '';
    }

    // 2. Tabla inicial: Personal en servicio en el turno en curso
    const enServicio = ViseScheduler.getPersonalEnServicioActual(
      data,
      dates[0].iso,
      state.activeZone
    );
    const notaMadrugada = enServicio.isAfterMidnightNightShift
      ? ' (Continuidad turno nocturno iniciado ayer 18:00)'
      : '';
    document.getElementById('active-shift-badge').textContent = `${state.activeZone} | ${
      enServicio.isOperationalMatch ? 'TURNO ACTIVO:' : 'FECHA REF:'
    } ${ColombiaHolidays.formatDDMMYYYY(enServicio.evalDate)} | Franja: ${enServicio.franjaActual}${notaMadrugada}`;

    const tbodyServicio = document.getElementById('tbody-en-servicio');
    if (enServicio.activos.length === 0) {
      tbodyServicio.innerHTML = `<tr><td colspan="5">No hay personal programado activo en ${state.activeZone} para la franja en curso.</td></tr>`;
    } else {
      tbodyServicio.innerHTML = enServicio.activos
        .map(
          (item) => `
          <tr>
            <td><strong>${item.puestoNombre}</strong></td>
            <td>${item.franja}</td>
            <td><strong>${item.cc}</strong></td>
            <td>${item.nombre}</td>
            <td><span class="badge ${
              item.estado === 'ADICIONAL'
                ? 'color-adicional'
                : item.estado === 'DISPONIBLE'
                ? 'color-disponible'
                : 'color-cian'
            }">${item.estado}</span></td>
          </tr>`
        )
        .join('');
    }

    // 3. Renderizar cada Puesto de la zona por separado
    const container = document.getElementById('puestos-programacion-container');
    const startIso = dates[0].iso;
    const endIso = dates[dates.length - 1].iso;

    if (puestosZona.length === 0) {
      container.innerHTML = `<div class="card section-block" style="padding:20px;text-align:center;">
        No hay puestos registrados en la zona <strong>${state.activeZone}</strong>.
      </div>`;
    } else {
      container.innerHTML = puestosZona
        .map((puesto) => {
          const esNoConv = ViseScheduler.isNoConvencional(puesto.tipo);
          // Agrupar colaboradores por color: 1° Gris, 2° Fucsia, 3° Cian
          const colabsPuesto = ViseStorage.sortColaboradoresByColor(
            data.colaboradores.filter((c) => {
              if (c.puestoId !== puesto.id) return false;
              if (c.estado === 'ACTIVO') return true;
              return c.fechaRetiro && c.fechaRetiro >= startIso;
            })
          );

          const pillsHtml = colabsPuesto
            .map(
              (c) => `
              <span class="colab-pill color-${c.color}" data-cc="${c.cc}" title="Tripleta ${c.color.toUpperCase()} — Clic para resaltar turnos de ${c.nombre}">
                <span>${c.nombre}</span>
                <strong>[${c.cc}]</strong>
                ${c.estado === 'RETIRADO' ? '<em>(Retiro: ' + c.fechaRetiro + ')</em>' : ''}
              </span>`
            )
            .join('');

          const thDays = dates
            .map(
              (d) =>
                `<th class="th-day-name ${d.isRed ? 'is-sunday-or-holiday' : ''}">${d.dayName}</th>`
            )
            .join('');
          const thDates = dates
            .map(
              (d) =>
                `<th class="th-day-date ${d.isRed ? 'is-sunday-or-holiday' : ''}">${d.formatted}</th>`
            )
            .join('');

          const rowsHtml = ViseStorage.STANDARD_FRANJAS.map((franja) => {
            const cellsHtml = dates
              .map((dObj) => {
                const cell = data.turnos?.[puesto.id]?.[dObj.iso]?.[franja];
                // En fila DESCANSO o puestos No Convencionales, si no hay asignación queda en blanco limpio
                const renderBlanco = esNoConv || franja === 'DESCANSO';
                let cellClass = renderBlanco ? 'color-blanco-nc' : 'color-vacio';
                let cellInner = renderBlanco ? '&nbsp;' : 'VACÍO';
                let dataCC = '';

                if (cell && cell.estado !== 'VACIO') {
                  const customTag = cell.horarioCustom
                    ? `<span class="custom-hours-tag">${cell.horarioCustom}</span>`
                    : '';

                  if (franja === 'DESCANSO') {
                    // En fila DESCANSO solo se muestra el titular en descanso
                    cellClass = `color-${cell.color || 'gris'}`;
                    cellInner = `${cell.cc}`;
                    dataCC = cell.cc || '';
                  } else if (cell.estado === 'DISPONIBLE') {
                    cellClass = 'color-disponible';
                    const dispTag = cell.dispCC
                      ? `<span class="custom-hours-tag">CC: ${cell.dispCC}</span>`
                      : '';
                    cellInner = `DISPONIBLE${dispTag}${customTag}`;
                    dataCC = cell.dispCC || '';
                  } else if (cell.estado === 'ADICIONAL') {
                    cellClass = 'color-adicional';
                    cellInner = `${cell.cc}${customTag}`;
                    dataCC = cell.cc;
                  } else if (cell.estado === 'NO_PRESTADO') {
                    cellClass = 'color-no-prestado';
                    cellInner = 'NO PRESTADO';
                    dataCC = cell.cc || '';
                  } else {
                    cellClass = `color-${cell.color || 'gris'}`;
                    cellInner = `${cell.cc}${customTag}`;
                    dataCC = cell.cc;
                  }
                }

                return `<td class="shift-cell ${cellClass}"
                            data-puesto="${puesto.id}"
                            data-date="${dObj.iso}"
                            data-franja="${franja}"
                            data-cc="${dataCC}"
                            title="Toque para editar (${dObj.formatted} - ${franja})">
                          ${cellInner}
                        </td>`;
              })
              .join('');

            return `<tr><td class="malla-col-label">${franja}</td>${cellsHtml}</tr>`;
          }).join('');

          // Abajo izquierda: Novedades de faltantes del puesto (incluye campo TURNO)
          const novedadesPuesto = data.novedades.filter(
            (n) =>
              n.puestoId === puesto.id && n.fechaInicio <= endIso && n.fechaFin >= startIso
          );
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

          // Abajo derecha: Colaboradores que cubrieron la novedad
          const coberturas = [];
          dates.forEach((dObj) => {
            const daySlots = data.turnos?.[puesto.id]?.[dObj.iso];
            if (!daySlots) return;
            Object.entries(daySlots).forEach(([franja, cell]) => {
              if (cell.estado === 'DISPONIBLE') {
                coberturas.push({
                  fecha: dObj.formatted,
                  franja: cell.horarioCustom ? `${franja} (${cell.horarioCustom})` : franja,
                  cc: cell.dispCC ? `DISPONIBLE (${cell.dispCC})` : 'DISPONIBLE',
                  nombre: cell.dispNombre || 'CUBIERTO POR DISPONIBLE',
                  estado: 'DISPONIBLE',
                });
              } else if (cell.estado === 'ADICIONAL') {
                const colabCub = data.colaboradores.find((c) => c.cc === cell.cc);
                coberturas.push({
                  fecha: dObj.formatted,
                  franja: cell.horarioCustom ? `${franja} (${cell.horarioCustom})` : franja,
                  cc: cell.cc,
                  nombre: colabCub ? colabCub.nombre : 'COLABORADOR ADICIONAL DE ZONA',
                  estado: 'ADICIONAL',
                });
              }
            });
          });

          const cobRightRows =
            coberturas.length === 0
              ? `<tr><td colspan="4">Sin coberturas registradas en esta quincena.</td></tr>`
              : coberturas
                  .map(
                    (c) => `
                    <tr>
                      <td>${c.fecha}</td>
                      <td>${c.franja}</td>
                      <td class="${
                        c.estado === 'DISPONIBLE' ? 'color-disponible' : 'color-adicional'
                      }"><strong>${c.cc}</strong></td>
                      <td>${c.nombre}</td>
                    </tr>`
                  )
                  .join('');

          return `
            <article class="puesto-card">
              <div class="puesto-top-banner">
                <div class="puesto-title-block">
                  <i class="fa-solid fa-location-dot"></i> [${puesto.zona}] ${puesto.nombre} | CÓDIGO: ${puesto.codigo} | ${formatTipoPuestoBadge(puesto.tipo)}
                </div>
                <div class="puesto-colabs-strip">${pillsHtml}</div>
              </div>

              <div class="table-responsive">
                <table class="malla-table">
                  <thead>
                    <tr>
                      <th rowspan="2" class="malla-col-label">HORARIO</th>
                      ${thDays}
                    </tr>
                    <tr>
                      ${thDates}
                    </tr>
                  </thead>
                  <tbody>
                    ${rowsHtml}
                  </tbody>
                </table>
              </div>

              <div class="puesto-bottom-split">
                <div class="subtable-box">
                  <div class="subtable-title-left">
                    <i class="fa-solid fa-circle-exclamation"></i> OBSERVACIÓN DE NOVEDADES (FALTANTES PRESENTADAS)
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
                        <th>CÉDULA / TIPO</th>
                        <th>COLABORADOR QUE CUBRE</th>
                      </tr>
                    </thead>
                    <tbody>${cobRightRows}</tbody>
                  </table>
                </div>
              </div>
            </article>`;
        })
        .join('');
    }

    // 4. Consolidados finales de la zona activa
    const { adicionales, noPrestados } = ViseReports.getConsolidadosQuincena(
      data,
      dates,
      state.activeZone
    );
    document.getElementById('count-adicionales').textContent = adicionales.length;
    document.getElementById('tbody-consolidado-adicionales').innerHTML =
      adicionales.length === 0
        ? `<tr><td colspan="6">No se registran servicios adicionales en ${state.activeZone} para esta quincena.</td></tr>`
        : adicionales
            .map(
              (a) => `
              <tr>
                <td>${a.fecha}</td>
                <td><strong>${a.puesto}</strong></td>
                <td>${a.franja}</td>
                <td class="color-adicional"><strong>${a.cc}</strong></td>
                <td>${a.nombre}</td>
                <td>${a.nota}</td>
              </tr>`
            )
            .join('');

    document.getElementById('count-no-prestados').textContent = noPrestados.length;
    document.getElementById('tbody-consolidado-no-prestados').innerHTML =
      noPrestados.length === 0
        ? `<tr><td colspan="4">No se registran servicios no prestados en ${state.activeZone} para esta quincena.</td></tr>`
        : noPrestados
            .map(
              (np) => `
              <tr>
                <td>${np.fecha}</td>
                <td><strong>${np.puesto}</strong></td>
                <td>${np.franja}</td>
                <td>${np.nota}</td>
              </tr>`
            )
            .join('');

    bindDashboardInteractions();
    if (state.highlightedCC) applyHighlight(state.highlightedCC);
  }

  function bindDashboardInteractions() {
    document.querySelectorAll('.colab-pill').forEach((pill) => {
      pill.addEventListener('mouseenter', () => applyHighlight(pill.dataset.cc));
      pill.addEventListener('click', () => {
        const next = state.highlightedCC === pill.dataset.cc ? null : pill.dataset.cc;
        applyHighlight(next);
      });
    });

    document.querySelectorAll('.shift-cell').forEach((cell) => {
      cell.addEventListener('click', () => {
        openShiftEditModal(cell.dataset.puesto, cell.dataset.date, cell.dataset.franja);
      });
    });
  }

  // ==================== MODAL DE EDICIÓN DE CELDA DE TURNO ====================
  const modal = document.getElementById('modal-edit-shift');
  const selEstado = document.getElementById('edit-shift-estado');
  const continuityBox = document.getElementById('adicional-continuity-alert');
  const defaultModalActions = document.getElementById('modal-default-actions');

  function hideContinuityPrompt() {
    if (continuityBox) continuityBox.classList.add('hidden');
    if (defaultModalActions) defaultModalActions.classList.remove('hidden');
  }

  selEstado.addEventListener('change', () => {
    hideContinuityPrompt();
    const val = selEstado.value;
    document.getElementById('group-edit-titular').classList.toggle('hidden', val !== 'TITULAR');
    document.getElementById('group-edit-disponible').classList.toggle('hidden', val !== 'DISPONIBLE');
    document.getElementById('group-edit-adicional').classList.toggle('hidden', val !== 'ADICIONAL');

    document.getElementById('edit-disp-cc').required = val === 'DISPONIBLE';
    document.getElementById('edit-disp-nombre').required = val === 'DISPONIBLE';
  });

  document.getElementById('edit-shift-adicional-cc').addEventListener('change', hideContinuityPrompt);

  function openShiftEditModal(puestoId, isoDate, franja) {
    hideContinuityPrompt();
    const data = ViseStorage.load();
    const puesto = data.puestos.find((p) => p.id === puestoId);
    const cell = data.turnos?.[puestoId]?.[isoDate]?.[franja] || {
      estado: 'VACIO',
      cc: '',
      dispCC: '',
      dispNombre: '',
      horarioCustom: '',
      nota: '',
    };

    state.editingCell = { puestoId, isoDate, franja };
    document.getElementById('modal-shift-info').textContent = `${puesto.nombre} | Fecha: ${ColombiaHolidays.formatDDMMYYYY(
      isoDate
    )} | Horario: ${franja}`;

    const isDescanso = franja === 'DESCANSO';
    const isCustomHours = puesto.tipo === 'NO_CONVENCIONAL_CUSTOM' && !isDescanso;
    document.getElementById('group-edit-custom-hours').classList.toggle('hidden', !isCustomHours);
    if (isCustomHours && cell.horarioCustom && cell.horarioCustom.includes(' - ')) {
      const [hIni, hFin] = cell.horarioCustom.split(' - ');
      document.getElementById('edit-hora-inicio').value = hIni.trim();
      document.getElementById('edit-hora-fin').value = hFin.trim();
    }

    // Configurar opciones según si es fila DESCANSO o franja laboral
    if (isDescanso) {
      selEstado.innerHTML = `
        <option value="TITULAR">Titular que se encuentra descansando</option>
        <option value="VACIO">En blanco (Sin asignar / Realizó turno adicional)</option>
      `;
    } else {
      selEstado.innerHTML = `
        <option value="TITULAR">Titular Asignado (Color del colaborador)</option>
        <option value="DISPONIBLE">Cubierto por Disponible (Fondo Blanco + Cédula)</option>
        <option value="ADICIONAL">Cubierto por Turno Adicional (Fondo Verde)</option>
        <option value="NO_PRESTADO">Servicio No Prestado (Fondo Rojo)</option>
        <option value="VACIO">Dejar Vacío / Sin Cubrir</option>
      `;
    }

    // Colaboradores del puesto ordenados por color (1° Gris, 2° Fucsia, 3° Cian)
    const colabsPuesto = ViseStorage.sortColaboradoresByColor(
      data.colaboradores.filter((c) => c.puestoId === puestoId)
    );
    document.getElementById('edit-shift-titular-cc').innerHTML =
      colabsPuesto.length === 0
        ? `<option value="">-- Sin colaboradores asignados a este puesto --</option>`
        : colabsPuesto
            .map(
              (c) =>
                `<option value="${c.cc}">${c.cc} - ${c.nombre} (${c.color.toUpperCase()})</option>`
            )
            .join('');

    if (cell.cc && colabsPuesto.some((c) => c.cc === cell.cc)) {
      document.getElementById('edit-shift-titular-cc').value = cell.cc;
    }

    const otrosColabs = ViseStorage.sortColaboradoresByColor(
      data.colaboradores.filter((c) => c.estado === 'ACTIVO')
    );
    document.getElementById('edit-shift-adicional-cc').innerHTML = otrosColabs
      .map((c) => `<option value="${c.cc}">${c.cc} - ${c.nombre}</option>`)
      .join('');

    document.getElementById('edit-disp-cc').value = cell.dispCC || '';
    document.getElementById('edit-disp-nombre').value = cell.dispNombre || '';

    if (isDescanso) {
      selEstado.value = cell.estado === 'TITULAR' && cell.cc ? 'TITULAR' : 'VACIO';
    } else {
      selEstado.value = cell.estado === 'VACIO' ? 'TITULAR' : cell.estado;
    }

    selEstado.dispatchEvent(new Event('change'));
    document.getElementById('edit-shift-nota').value = cell.nota || '';
    modal.classList.remove('hidden');
  }

  function persistShiftEdit(forceAdicionalContinuo = false) {
    const { puestoId, isoDate, franja } = state.editingCell;
    const estado = selEstado.value;
    const nota = document.getElementById('edit-shift-nota').value.trim();
    const data = ViseStorage.load();
    const puesto = data.puestos.find((p) => p.id === puestoId);
    const isDescanso = franja === 'DESCANSO';

    if (!data.turnos[puestoId]) data.turnos[puestoId] = {};
    if (!data.turnos[puestoId][isoDate]) data.turnos[puestoId][isoDate] = {};

    const isCustomHours = puesto && puesto.tipo === 'NO_CONVENCIONAL_CUSTOM' && !isDescanso;
    const horarioCustom = isCustomHours
      ? `${document.getElementById('edit-hora-inicio').value} - ${document.getElementById('edit-hora-fin').value}`
      : '';

    if (isDescanso) {
      if (estado === 'TITULAR') {
        const cc = document.getElementById('edit-shift-titular-cc').value;
        if (!cc) {
          alert('Este puesto no tiene colaboradores titulares asignados.');
          return;
        }
        const colab = data.colaboradores.find((c) => c.cc === cc);
        data.turnos[puestoId][isoDate][franja] = {
          estado: 'TITULAR',
          cc,
          color: colab ? colab.color : 'gris',
          horarioCustom: '',
          nota,
        };
      } else {
        data.turnos[puestoId][isoDate][franja] = {
          estado: 'VACIO',
          cc: '',
          color: 'blanco',
          horarioCustom: '',
          nota,
        };
      }
      ViseStorage.save(data);
      modal.classList.add('hidden');
      renderDashboard();
      return;
    }

    if (estado === 'TITULAR') {
      const cc = document.getElementById('edit-shift-titular-cc').value;
      if (!cc) {
        alert('Este puesto no tiene colaboradores asignados. Asigne un colaborador en "Puestos y Colaboradores" o use Disponible/Adicional.');
        return;
      }
      const colab = data.colaboradores.find((c) => c.cc === cc);
      data.turnos[puestoId][isoDate][franja] = {
        estado: 'TITULAR',
        cc,
        color: colab ? colab.color : 'gris',
        horarioCustom,
        nota,
      };
    } else if (estado === 'DISPONIBLE') {
      const dispCC = document.getElementById('edit-disp-cc').value.trim();
      const dispNombre = document.getElementById('edit-disp-nombre').value.trim().toUpperCase();
      data.turnos[puestoId][isoDate][franja] = {
        estado: 'DISPONIBLE',
        cc: '',
        dispCC,
        dispNombre,
        color: 'disponible',
        horarioCustom,
        nota: nota || `Cubierto por disponible: ${dispNombre}`,
      };
    } else if (estado === 'ADICIONAL') {
      const ccAdicional = document.getElementById('edit-shift-adicional-cc').value;

      // Validar continuidad con otros turnos del mismo colaborador antes de guardar
      if (!forceAdicionalContinuo && continuityBox) {
        const conflictos = ViseScheduler.verificarContinuidadAdicional(
          data,
          ccAdicional,
          isoDate,
          franja
        );
        if (conflictos.length > 0) {
          const colabAdic = data.colaboradores.find((c) => c.cc === ccAdicional);
          const detalle = conflictos
            .map((c) => `${c.puestoNombre} (${c.fechaFormatted} | ${c.franja}) — ${c.motivo}`)
            .join('; ');
          document.getElementById('adicional-continuity-msg').textContent =
            `El colaborador ${colabAdic ? colabAdic.nombre : ccAdicional} presenta continuidad operativa: ${detalle}. ¿Desea confirmar la asignación de este adicional continuo o cancelar?`;
          continuityBox.classList.remove('hidden');
          if (defaultModalActions) defaultModalActions.classList.add('hidden');
          return;
        }
      }

      data.turnos[puestoId][isoDate][franja] = {
        estado: 'ADICIONAL',
        cc: ccAdicional,
        color: 'adicional',
        horarioCustom,
        nota: nota || 'Turno adicional cubierto por colaborador de zona',
      };

      // Quitar de la celda DESCANSO al colaborador cuando hace adicional estando descansando
      ViseStorage.limpiarDescansoPorAdicional(data, ccAdicional, isoDate);
    } else if (estado === 'NO_PRESTADO') {
      const prevCC = data.turnos[puestoId][isoDate][franja]?.cc || '';
      data.turnos[puestoId][isoDate][franja] = {
        estado: 'NO_PRESTADO',
        cc: prevCC,
        color: 'no-prestado',
        horarioCustom: '',
        nota: nota || 'Servicio no prestado',
      };
    } else {
      data.turnos[puestoId][isoDate][franja] = {
        estado: 'VACIO',
        cc: '',
        color: 'vacio',
        horarioCustom: '',
        nota: '',
      };
    }

    hideContinuityPrompt();
    ViseStorage.save(data);
    modal.classList.add('hidden');
    renderDashboard();
  }

  document.getElementById('btn-close-modal').addEventListener('click', () => {
    hideContinuityPrompt();
    modal.classList.add('hidden');
  });
  document.getElementById('btn-cancel-modal').addEventListener('click', () => {
    hideContinuityPrompt();
    modal.classList.add('hidden');
  });

  if (document.getElementById('btn-confirm-adicional-continuo')) {
    document.getElementById('btn-confirm-adicional-continuo').addEventListener('click', () => {
      persistShiftEdit(true);
    });
  }

  if (document.getElementById('btn-cancel-adicional-continuo')) {
    document.getElementById('btn-cancel-adicional-continuo').addEventListener('click', () => {
      hideContinuityPrompt();
      modal.classList.add('hidden');
    });
  }

  document.getElementById('form-edit-shift').addEventListener('submit', (e) => {
    e.preventDefault();
    persistShiftEdit(false);
  });

  // ==================== PESTAÑA 2: PUESTOS Y COLABORADORES ====================
  function updateSwapColaboradoresSelects() {
    const swapPuestoSel = document.getElementById('swap-puesto');
    const swapColabA = document.getElementById('swap-colab-a');
    const swapColabB = document.getElementById('swap-colab-b');
    if (!swapPuestoSel || !swapColabA || !swapColabB) return;

    const data = ViseStorage.load();
    const puestoId = swapPuestoSel.value;
    const colabs = ViseStorage.sortColaboradoresByColor(
      data.colaboradores.filter((c) => c.puestoId === puestoId && c.estado === 'ACTIVO')
    );

    const optionsHtml =
      colabs.length === 0
        ? `<option value="">-- Sin colaboradores activos en este puesto --</option>`
        : colabs
            .map(
              (c) =>
                `<option value="${c.id}">[${c.color.toUpperCase()}] ${c.nombre} (${c.cc})</option>`
            )
            .join('');

    swapColabA.innerHTML = optionsHtml;
    swapColabB.innerHTML = optionsHtml;
    if (colabs.length >= 2) {
      swapColabA.value = colabs[0].id;
      swapColabB.value = colabs[1].id;
    }
  }

  function renderPersonalTab() {
    const data = ViseStorage.load();
    const selZonaPuesto = document.getElementById('puesto-zona');

    if (state.currentUser.rol === 'SUPERVISOR') {
      selZonaPuesto.innerHTML = `<option value="${state.currentUser.zona}">${state.currentUser.zona}</option>`;
      selZonaPuesto.disabled = true;
    } else {
      selZonaPuesto.innerHTML = ViseStorage.ZONAS.map(
        (z) => `<option value="${z}">${z}</option>`
      ).join('');
      selZonaPuesto.disabled = false;
    }

    const puestosVisibles = getVisiblePuestos(data, false);
    document.getElementById('tbody-puestos').innerHTML = puestosVisibles
      .map(
        (p) => `
        <tr>
          <td><strong>${p.zona}</strong></td>
          <td><strong>${p.codigo}</strong></td>
          <td>${p.nombre}</td>
          <td>${formatTipoPuestoBadge(p.tipo)}</td>
          <td>
            <button class="btn btn-secondary btn-sm btn-edit-puesto" data-id="${p.id}">Editar</button>
            <button class="btn btn-danger btn-sm btn-del-puesto" data-id="${p.id}">Eliminar</button>
          </td>
        </tr>`
      )
      .join('');

    document.querySelectorAll('.btn-edit-puesto').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = ViseStorage.load().puestos.find((x) => x.id === btn.dataset.id);
        if (!p) return;
        document.getElementById('puesto-edit-id').value = p.id;
        document.getElementById('puesto-zona').value = p.zona;
        document.getElementById('puesto-codigo').value = p.codigo;
        document.getElementById('puesto-nombre').value = p.nombre;
        document.getElementById('puesto-tipo').value = p.tipo;
        document.getElementById('btn-cancel-puesto').classList.remove('hidden');
      });
    });

    document.querySelectorAll('.btn-del-puesto').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (confirm('¿Confirma eliminar este puesto y su malla asociada?')) {
          try {
            ViseStorage.deletePuesto(btn.dataset.id);
            renderPersonalTab();
          } catch (err) {
            alert(err.message);
          }
        }
      });
    });

    const puestosOptionsHtml = puestosVisibles
      .map((p) => `<option value="${p.id}">[${p.zona}] ${p.codigo} - ${p.nombre}</option>`)
      .join('');

    document.getElementById('colab-puesto').innerHTML = puestosOptionsHtml;

    const swapPuestoSel = document.getElementById('swap-puesto');
    if (swapPuestoSel) {
      const prevSwap = swapPuestoSel.value;
      swapPuestoSel.innerHTML = puestosOptionsHtml;
      if (prevSwap && puestosVisibles.some((p) => p.id === prevSwap)) {
        swapPuestoSel.value = prevSwap;
      }
      updateSwapColaboradoresSelects();
    }

    const puestosIdsVisibles = new Set(puestosVisibles.map((p) => p.id));
    // Ordenar colaboradores por Puesto y luego por color: 1° Gris, 2° Fucsia, 3° Cian
    const colabsVisibles = data.colaboradores
      .filter((c) => puestosIdsVisibles.has(c.puestoId))
      .sort((a, b) => {
        if (a.puestoId !== b.puestoId) return a.puestoId.localeCompare(b.puestoId);
        const oa = ViseStorage.COLOR_ORDER[a.color] || 99;
        const ob = ViseStorage.COLOR_ORDER[b.color] || 99;
        return oa - ob;
      });

    document.getElementById('tbody-colaboradores').innerHTML = colabsVisibles
      .map((c) => {
        const puesto = data.puestos.find((p) => p.id === c.puestoId);
        return `
          <tr>
            <td><strong>${puesto ? puesto.zona : '-'}</strong></td>
            <td><strong>${c.cc}</strong></td>
            <td>${c.nombre}</td>
            <td>${c.cargo}</td>
            <td>${puesto ? puesto.nombre : c.puestoId}</td>
            <td class="color-${c.color}"><strong>${c.color.toUpperCase()}</strong></td>
            <td>${
              c.estado === 'ACTIVO'
                ? `ACTIVO (Desde ${c.fechaIngreso || '-'})`
                : `RETIRADO (Hasta ${c.fechaRetiro})`
            }</td>
            <td>
              <button class="btn btn-secondary btn-sm btn-edit-colab" data-id="${c.id}">Editar</button>
              <button class="btn btn-danger btn-sm btn-del-colab" data-id="${c.id}">Eliminar</button>
            </td>
          </tr>`;
      })
      .join('');

    document.querySelectorAll('.btn-edit-colab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const col = ViseStorage.load().colaboradores.find((x) => x.id === btn.dataset.id);
        if (!col) return;
        document.getElementById('colab-edit-id').value = col.id;
        document.getElementById('colab-cc').value = col.cc;
        document.getElementById('colab-nombre').value = col.nombre;
        document.getElementById('colab-cargo').value = col.cargo;
        document.getElementById('colab-puesto').value = col.puestoId;
        document.getElementById('colab-color').value = col.color;
        document.getElementById('colab-fecha-ingreso').value = col.fechaIngreso || '';
        document.getElementById('btn-cancel-colab').classList.remove('hidden');
      });
    });

    document.querySelectorAll('.btn-del-colab').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (confirm('¿Confirma eliminar este colaborador del sistema?')) {
          ViseStorage.deleteColaborador(btn.dataset.id);
          renderPersonalTab();
        }
      });
    });
  }

  if (document.getElementById('swap-puesto')) {
    document.getElementById('swap-puesto').addEventListener('change', updateSwapColaboradoresSelects);
  }

  if (document.getElementById('form-swap-tripleta')) {
    document.getElementById('form-swap-tripleta').addEventListener('submit', (e) => {
      e.preventDefault();
      try {
        const idA = document.getElementById('swap-colab-a').value;
        const idB = document.getElementById('swap-colab-b').value;
        const { colA, colB } = ViseStorage.intercambiarTripletaColaboradores(idA, idB);
        renderPersonalTab();
        alert(
          `Intercambio de tripleta realizado correctamente:\n\n` +
            `• ${colA.nombre} ahora tiene tripleta ${colA.color.toUpperCase()}\n` +
            `• ${colB.nombre} ahora tiene tripleta ${colB.color.toUpperCase()}\n\n` +
            `La programación y el orden visual del puesto se han actualizado.`
        );
      } catch (err) {
        alert(err.message);
      }
    });
  }

  document.getElementById('form-puesto').addEventListener('submit', (e) => {
    e.preventDefault();
    try {
      ViseStorage.savePuesto({
        id: document.getElementById('puesto-edit-id').value || null,
        zona: document.getElementById('puesto-zona').value,
        codigo: document.getElementById('puesto-codigo').value,
        nombre: document.getElementById('puesto-nombre').value,
        tipo: document.getElementById('puesto-tipo').value,
      });
      e.target.reset();
      document.getElementById('puesto-edit-id').value = '';
      document.getElementById('btn-cancel-puesto').classList.add('hidden');
      renderPersonalTab();
      alert('Puesto guardado correctamente.');
    } catch (err) {
      alert(err.message);
    }
  });

  document.getElementById('btn-cancel-puesto').addEventListener('click', () => {
    document.getElementById('form-puesto').reset();
    document.getElementById('puesto-edit-id').value = '';
    document.getElementById('btn-cancel-puesto').classList.add('hidden');
  });

  document.getElementById('form-colaborador').addEventListener('submit', (e) => {
    e.preventDefault();
    try {
      ViseStorage.saveColaborador({
        id: document.getElementById('colab-edit-id').value || null,
        cc: document.getElementById('colab-cc').value,
        nombre: document.getElementById('colab-nombre').value,
        cargo: document.getElementById('colab-cargo').value,
        puestoId: document.getElementById('colab-puesto').value,
        color: document.getElementById('colab-color').value,
        fechaIngreso: document.getElementById('colab-fecha-ingreso').value,
      });
      e.target.reset();
      document.getElementById('colab-edit-id').value = '';
      document.getElementById('btn-cancel-colab').classList.add('hidden');
      renderPersonalTab();
      alert('Colaborador guardado exitosamente.');
    } catch (err) {
      alert(err.message);
    }
  });

  document.getElementById('btn-cancel-colab').addEventListener('click', () => {
    document.getElementById('form-colaborador').reset();
    document.getElementById('colab-edit-id').value = '';
    document.getElementById('btn-cancel-colab').classList.add('hidden');
  });

  // ==================== PESTAÑA 3: GENERADOR (CONTINUIDAD VS MANUAL) ====================
  function updateContinuidadUI() {
    const data = ViseStorage.load();
    const puestoId = document.getElementById('gen-puesto').value;
    const y = Number(document.getElementById('gen-year').value);
    const m = Number(document.getElementById('gen-month').value);
    const q = Number(document.getElementById('gen-quincena').value);
    const ciclo = document.getElementById('gen-ciclo').value;
    const modoSel = document.getElementById('gen-modo-ciclo');
    const hint = document.getElementById('gen-continuidad-status');
    const panel = document.getElementById('cycle-start-panel');

    if (!puestoId) {
      panel.classList.add('hidden');
      hint.textContent = '';
      return;
    }

    const cont = ViseScheduler.calcularContinuidadCicloAnterior(data, puestoId, y, m, q, ciclo);
    if (cont.found) {
      hint.textContent =
        'Se detectó programación en la quincena anterior: puede continuar la secuencia automáticamente o elegir el día inicial manual.';
    } else {
      hint.textContent =
        'Sin programación registrada en la quincena anterior para este puesto: use la Opción 2 para definir el día inicial de cada colaborador.';
      if (modoSel.value === 'CONTINUAR') {
        modoSel.value = 'MANUAL_CICLO';
      }
    }

    panel.classList.toggle('hidden', modoSel.value !== 'MANUAL_CICLO');
  }

  function renderCycleStartSelectors() {
    const data = ViseStorage.load();
    const puestoId = document.getElementById('gen-puesto').value;
    const ciclo = document.getElementById('gen-ciclo').value;
    const listContainer = document.getElementById('gen-colabs-cycle-list');

    if (!puestoId) {
      listContainer.innerHTML = '<small>No hay puestos regulares disponibles en esta zona.</small>';
      return;
    }

    const colabs = ViseStorage.sortColaboradoresByColor(
      data.colaboradores.filter((c) => c.puestoId === puestoId && c.estado === 'ACTIVO')
    );

    if (colabs.length === 0) {
      listContainer.innerHTML =
        '<small>Este puesto aún no tiene colaboradores activos asignados.</small>';
      return;
    }

    const options2x2x2 = [
      { val: 0, label: 'Día 1 del ciclo (Diurno 06:00-18:00 — Día 1)' },
      { val: 1, label: 'Día 2 del ciclo (Diurno 06:00-18:00 — Día 2)' },
      { val: 2, label: 'Día 3 del ciclo (Nocturno 18:00-06:00 — Noche 1)' },
      { val: 3, label: 'Día 4 del ciclo (Nocturno 18:00-06:00 — Noche 2)' },
      { val: 4, label: 'Día 5 del ciclo (Descanso — Día 1)' },
      { val: 5, label: 'Día 6 del ciclo (Descanso — Día 2)' },
    ];

    const options5x2 = [
      { val: 0, label: 'Día 1 del ciclo (Laboral — Día 1)' },
      { val: 1, label: 'Día 2 del ciclo (Laboral — Día 2)' },
      { val: 2, label: 'Día 3 del ciclo (Laboral — Día 3)' },
      { val: 3, label: 'Día 4 del ciclo (Laboral — Día 4)' },
      { val: 4, label: 'Día 5 del ciclo (Laboral — Día 5)' },
      { val: 5, label: 'Día 6 del ciclo (Descanso — Día 1)' },
      { val: 6, label: 'Día 7 del ciclo (Descanso — Día 2)' },
    ];

    const opts = ciclo === '2x2x2' ? options2x2x2 : options5x2;

    listContainer.innerHTML = colabs
      .map((c, idx) => {
        const defaultIdx = ciclo === '2x2x2' ? (idx * 2) % 6 : (idx * 2) % 7;
        const selectOpts = opts
          .map(
            (o) =>
              `<option value="${o.val}" ${o.val === defaultIdx ? 'selected' : ''}>${o.label}</option>`
          )
          .join('');
        return `
          <div class="cycle-colab-row">
            <div class="cycle-colab-info">
              <span class="swatch color-${c.color}"></span>
              <span>${c.nombre} [${c.cc}]</span>
            </div>
            <select class="cycle-start-select" data-colab-id="${c.id}">
              ${selectOpts}
            </select>
          </div>`;
      })
      .join('');
  }

  function updateNoConvencionalFormUI() {
    const data = ViseStorage.load();
    const puestoId = document.getElementById('man-puesto').value;
    const puesto = data.puestos.find((p) => p.id === puestoId);
    const customGroup = document.getElementById('custom-hours-group');
    const hint = document.getElementById('man-puesto-mode-hint');

    if (!puesto) {
      customGroup.classList.add('hidden');
      hint.textContent = '';
      return;
    }

    if (puesto.tipo === 'NO_CONVENCIONAL_CUSTOM') {
      customGroup.classList.remove('hidden');
      hint.textContent =
        'Modalidad: Programación No Convencional Diferente a 12 Horas (Ingrese hora de inicio y finalización).';
    } else {
      customGroup.classList.add('hidden');
      hint.textContent =
        'Modalidad: Programación No Convencional 12 Horas (Turnos estándar 06:00-18:00, 18:00-06:00 y Descanso).';
    }
  }

  function renderGeneradorTab() {
    const data = ViseStorage.load();
    const puestosVisibles = getVisiblePuestos(data, false);
    const regulares = puestosVisibles.filter((p) => !ViseScheduler.isNoConvencional(p.tipo));
    const noConvencionales = puestosVisibles.filter((p) => ViseScheduler.isNoConvencional(p.tipo));

    document.getElementById('gen-puesto').innerHTML = regulares
      .map((p) => `<option value="${p.id}">[${p.zona}] ${p.codigo} - ${p.nombre} (${p.tipo})</option>`)
      .join('');

    const selectedReg = regulares.find((p) => p.id === document.getElementById('gen-puesto').value);
    if (selectedReg) {
      document.getElementById('gen-ciclo').value = selectedReg.tipo;
    }
    renderCycleStartSelectors();
    updateContinuidadUI();

    document.getElementById('man-puesto').innerHTML = noConvencionales
      .map((p) => `<option value="${p.id}">[${p.zona}] ${p.codigo} - ${p.nombre} (${formatTipoPuestoBadge(p.tipo)})</option>`)
      .join('');
    updateNoConvencionalFormUI();

    const puestosIdsVisibles = new Set(puestosVisibles.map((p) => p.id));
    document.getElementById('man-cc').innerHTML = ViseStorage.sortColaboradoresByColor(
      data.colaboradores.filter((c) => c.estado === 'ACTIVO' && puestosIdsVisibles.has(c.puestoId))
    )
      .map((c) => `<option value="${c.cc}">${c.cc} - ${c.nombre}</option>`)
      .join('');
  }

  document.getElementById('gen-puesto').addEventListener('change', () => {
    const data = ViseStorage.load();
    const p = data.puestos.find((x) => x.id === document.getElementById('gen-puesto').value);
    if (p && (p.tipo === '2x2x2' || p.tipo === '5x2')) {
      document.getElementById('gen-ciclo').value = p.tipo;
    }
    renderCycleStartSelectors();
    updateContinuidadUI();
  });

  ['gen-year', 'gen-month', 'gen-quincena', 'gen-ciclo'].forEach((id) => {
    document.getElementById(id).addEventListener('change', () => {
      renderCycleStartSelectors();
      updateContinuidadUI();
    });
  });

  document.getElementById('gen-modo-ciclo').addEventListener('change', updateContinuidadUI);
  document.getElementById('man-puesto').addEventListener('change', updateNoConvencionalFormUI);

  document.getElementById('form-generar-auto').addEventListener('submit', (e) => {
    e.preventDefault();
    showLoader('Generando malla automática de turnos...');
    try {
      const puestoId = document.getElementById('gen-puesto').value;
      const y = Number(document.getElementById('gen-year').value);
      const m = Number(document.getElementById('gen-month').value);
      const q = Number(document.getElementById('gen-quincena').value);
      const ciclo = document.getElementById('gen-ciclo').value;
      const usarContinuidad = document.getElementById('gen-modo-ciclo').value === 'CONTINUAR';

      const startOffsetsMap = {};
      document.querySelectorAll('.cycle-start-select').forEach((sel) => {
        startOffsetsMap[sel.dataset.colabId] = Number(sel.value);
      });

      ViseScheduler.generarProgramacionAutomatica(
        puestoId,
        y,
        m,
        q,
        ciclo,
        startOffsetsMap,
        usarContinuidad
      );
      hideLoader();
      alert(
        usarContinuidad
          ? `Programación (${ciclo}) generada continuando exactamente la secuencia de la quincena anterior.`
          : `Programación (${ciclo}) generada con los días iniciales seleccionados por colaborador.`
      );
    } catch (err) {
      hideLoader();
      alert(err.message);
    }
  });

  document.getElementById('form-generar-manual').addEventListener('submit', (e) => {
    e.preventDefault();
    try {
      ViseScheduler.asignarTurnoNoConvencional({
        puestoId: document.getElementById('man-puesto').value,
        isoDate: document.getElementById('man-fecha').value,
        filaMalla: document.getElementById('man-fila-malla').value,
        cc: document.getElementById('man-cc').value,
        horaInicio: document.getElementById('man-hora-inicio').value,
        horaFin: document.getElementById('man-hora-fin').value,
      });
      alert('Turno asignado correctamente en Programación No Convencional.');
    } catch (err) {
      alert(err.message);
    }
  });

  // ==================== PESTAÑA 4: REGISTRO DE NOVEDADES ====================
  function renderNovedadesTab() {
    const data = ViseStorage.load();
    const puestosVisibles = getVisiblePuestos(data, false);
    const puestosIdsVisibles = new Set(puestosVisibles.map((p) => p.id));

    document.getElementById('datalist-colaboradores').innerHTML = data.colaboradores
      .filter((c) => puestosIdsVisibles.has(c.puestoId))
      .map((c) => `<option value="${c.cc}">${c.nombre}</option>`)
      .join('');

    const novedadesVisibles = data.novedades.filter((n) => puestosIdsVisibles.has(n.puestoId));
    document.getElementById('tbody-historial-novedades').innerHTML = novedadesVisibles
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
            <td><button class="btn btn-danger btn-sm btn-del-nov" data-id="${n.id}">Borrar</button></td>
          </tr>`;
      })
      .join('');

    document.querySelectorAll('.btn-del-nov').forEach((btn) => {
      btn.addEventListener('click', () => {
        ViseStorage.eliminarNovedad(btn.dataset.id);
        renderNovedadesTab();
      });
    });
  }

  document.getElementById('nov-cc').addEventListener('input', (e) => {
    const cc = e.target.value.trim();
    const data = ViseStorage.load();
    const col = data.colaboradores.find((c) => c.cc === cc);
    const info = document.getElementById('nov-colab-info');
    if (col) {
      const p = data.puestos.find((x) => x.id === col.puestoId);
      info.textContent = `Colaborador: ${col.nombre} | Zona: ${p ? p.zona : ''} | Puesto: ${p ? p.nombre : ''}`;
    } else {
      info.textContent = '';
    }
  });

  document.getElementById('form-novedad').addEventListener('submit', (e) => {
    e.preventDefault();
    try {
      const turnoManualEl = document.getElementById('nov-turno');
      const res = ViseStorage.registrarNovedad({
        cc: document.getElementById('nov-cc').value,
        tipo: document.getElementById('nov-tipo').value,
        turnoManual: turnoManualEl ? turnoManualEl.value : 'AUTO',
        fechaInicio: document.getElementById('nov-fecha-inicio').value,
        fechaFin: document.getElementById('nov-fecha-fin').value,
        observacion: document.getElementById('nov-observacion').value,
      });
      e.target.reset();
      document.getElementById('nov-colab-info').textContent = '';
      renderNovedadesTab();

      if (res.novedad.tipo === 'Retiro') {
        alert(
          `Novedad de RETIRO registrada para ${res.colaborador.nombre}.\n\nLos turnos laborales desde la fecha de retiro quedaron disponibles para cubrir y puede registrar el reemplazo en el mismo puesto con el color "${res.colaborador.color.toUpperCase()}".`
        );
      } else {
        alert(
          `Novedad registrada (Turno: ${res.novedad.turno}): los turnos afectados quedaron vacíos en la programación del puesto (manteniendo los descansos) y el calendario individual fue actualizado.`
        );
      }
    } catch (err) {
      alert(err.message);
    }
  });

  // ==================== PESTAÑA 5: REPORTE INDIVIDUAL (CALENDARIO) ====================
  function renderReporteIndividualTab() {
    const data = ViseStorage.load();
    const puestosVisibles = getVisiblePuestos(data, false);
    const puestosIdsVisibles = new Set(puestosVisibles.map((p) => p.id));
    const colabsVisibles = data.colaboradores.filter((c) => puestosIdsVisibles.has(c.puestoId));

    const selColab = document.getElementById('rep-colab');
    const prevVal = selColab.value;
    selColab.innerHTML = colabsVisibles
      .map((c) => `<option value="${c.cc}">${c.cc} - ${c.nombre}</option>`)
      .join('');
    if (prevVal && colabsVisibles.some((c) => c.cc === prevVal)) {
      selColab.value = prevVal;
    }

    const cc = selColab.value;
    const y = Number(document.getElementById('rep-year').value);
    const m = Number(document.getElementById('rep-month').value);
    const q = document.getElementById('rep-quincena').value;

    const { colab, dates, eventosPorFecha } = ViseReports.getEmpleadoCalendarioData(
      data,
      cc,
      y,
      m,
      q
    );
    if (!colab) return;

    const puesto = data.puestos.find((p) => p.id === colab.puestoId);
    document.getElementById('rep-periodo-label').textContent = `${dates[0].formatted} al ${dates[dates.length - 1].formatted}`;
    document.getElementById('rep-employee-summary').innerHTML = `
      <div><strong>Colaborador:</strong> ${colab.nombre}</div>
      <div><strong>Cédula:</strong> ${colab.cc}</div>
      <div><strong>Cargo:</strong> ${colab.cargo}</div>
      <div><strong>Zona / Puesto Base:</strong> ${puesto ? `[${puesto.zona}] ${puesto.nombre}` : ''}</div>
    `;

    const grid = document.getElementById('individual-calendar-grid');
    const headers = ['LUNES', 'MARTES', 'MIÉRCOLES', 'JUEVES', 'VIERNES', 'SÁBADO', 'DOMINGO']
      .map((d) => `<div class="cal-weekday-header">${d}</div>`)
      .join('');

    const firstParts = dates[0].iso.split('-').map(Number);
    const firstJsDay = new Date(firstParts[0], firstParts[1] - 1, firstParts[2]).getDay();
    const offset = firstJsDay === 0 ? 6 : firstJsDay - 1;

    let boxesHtml = '';
    for (let i = 0; i < offset; i++) {
      boxesHtml += `<div class="cal-day-box out-of-quincena"></div>`;
    }

    dates.forEach((dObj) => {
      const evs = eventosPorFecha[dObj.iso] || [];
      const evHtml =
        evs.length === 0
          ? `<div class="cal-day-body cal-turno-descanso" style="color:#64748b;">Sin turno</div>`
          : evs
              .map(
                (ev) =>
                  `<div class="cal-day-body ${ev.cssClass}">
                    <div>${ev.texto}</div>
                    ${ev.puesto ? `<small>${ev.puesto}</small>` : ''}
                  </div>`
              )
              .join('');

      boxesHtml += `
        <div class="cal-day-box">
          <div class="cal-day-top ${dObj.isRed ? 'is-sunday-or-holiday' : ''}">
            <span>${dObj.dayName}</span>
            <span>${dObj.dayNumber}</span>
          </div>
          <div>${evHtml}</div>
        </div>`;
    });

    grid.innerHTML = headers + boxesHtml;
  }

  ['rep-colab', 'rep-year', 'rep-month', 'rep-quincena'].forEach((id) => {
    document.getElementById(id).addEventListener('change', renderReporteIndividualTab);
  });

  document.getElementById('btn-export-ind-excel').addEventListener('click', () => {
    showLoader('Exportando calendario individual con colores a Excel...');
    ViseReports.exportarCalendarioIndividualExcel(
      ViseStorage.load(),
      document.getElementById('rep-colab').value,
      Number(document.getElementById('rep-year').value),
      Number(document.getElementById('rep-month').value),
      document.getElementById('rep-quincena').value
    );
    hideLoader();
  });

  document.getElementById('btn-export-ind-pdf')?.addEventListener('click', async () => {
    showLoader('Generando documento PDF mensual completo...');
    await ViseReports.exportarCalendarioIndividualPDF(
      document.getElementById('rep-colab').value,
      Number(document.getElementById('rep-year').value),
      Number(document.getElementById('rep-month').value),
      document.getElementById('rep-quincena').value
    );
    hideLoader();
  });

  // ==================== SINCRONIZACIÓN EN TIEMPO REAL (PC <-> CELULAR) ====================
  ViseStorage.initRealtimeSync(() => {
    if (!state.currentUser) return;
    // No interrumpir si el usuario tiene abierto el modal de edición de celda
    if (!modal.classList.contains('hidden')) return;

    const activeTab = document.querySelector('.tab-content.active')?.id;
    if (activeTab === 'tab-dashboard') renderDashboard();
    if (activeTab === 'tab-personal') renderPersonalTab();
    if (activeTab === 'tab-generador') renderGeneradorTab();
    if (activeTab === 'tab-novedades') renderNovedadesTab();
    if (activeTab === 'tab-reporte-individual') renderReporteIndividualTab();
  });

  // ==================== RESTAURAR SESIÓN SI EXISTE ====================
  const activeSession = ViseStorage.getCurrentUser();
  if (activeSession) {
    applyAuthenticatedSession(activeSession);
  }
});
