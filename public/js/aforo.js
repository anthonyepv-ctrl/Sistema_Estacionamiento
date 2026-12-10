document.addEventListener('DOMContentLoaded', () => {
    const cardModuloAforo = document.getElementById('card-modulo-aforo');
    const btnBackToMenuAforo = document.getElementById('btn-back-to-menu-aforo');
    const viewDashboard = document.getElementById('view-dashboard');
    const viewAforo = document.getElementById('view-aforo');
    const parkingList = document.getElementById('parking-list');
    const cardCapacidad = document.getElementById('card-config-capacidad');
    const formCapacidad = document.getElementById('form-config-capacidad');
    const inputCapAutos = document.getElementById('input-cap-autos');
    const inputCapMotos = document.getElementById('input-cap-motos');
    const inputCapDiscapacidad = document.getElementById('input-cap-discapacidad');
    const hintCapDiscapacidad = document.getElementById('hint-cap-discapacidad');
    const btnGuardarCapacidad = document.getElementById('btn-guardar-capacidad');

    function calcularMinimoA120Client(capacidadAutos) {
        const total = Number(capacidadAutos);
        if (!Number.isFinite(total) || total <= 0) return 0;
        const porcentaje = Math.ceil(total * 0.04);
        return Math.min(total, Math.max(1, porcentaje));
    }

    function actualizarHintDiscapacidad() {
        const autos = Number(inputCapAutos ? inputCapAutos.value : 0);
        const min = calcularMinimoA120Client(autos);
        if (hintCapDiscapacidad) {
            hintCapDiscapacidad.textContent = min > 0
                ? `Mínimo legal Norma A.120: ${min} (entre ${min} y ${autos})`
                : 'Mínimo legal Norma A.120: —';
        }
        if (inputCapDiscapacidad) {
            inputCapDiscapacidad.min = String(min || 0);
        }
    }

    [inputCapAutos, inputCapMotos, inputCapDiscapacidad].forEach((inp) => {
        if (!inp) return;
        inp.addEventListener('input', () => {
            const limpio = String(inp.value || '').replace(/\D/g, '').slice(0, 4);
            if (inp.value !== limpio) inp.value = limpio;
            if (inp === inputCapAutos) actualizarHintDiscapacidad();
        });
    });

    if (cardModuloAforo && viewDashboard && viewAforo) {
        cardModuloAforo.addEventListener('click', (e) => {
            e.preventDefault();
            if (typeof window.mostrarPantalla === 'function') {
                window.mostrarPantalla('aforo');
            } else {
                document.querySelectorAll('.view-section').forEach(section => {
                    section.classList.remove('active');
                });
                viewAforo.classList.add('active');
            }
            cargarDatosAforo();
        });
    }

    if (btnBackToMenuAforo) {
        btnBackToMenuAforo.addEventListener('click', (e) => {
            e.preventDefault();
            if (typeof window.mostrarPantalla === 'function') {
                window.mostrarPantalla('dashboard');
            } else {
                viewAforo.classList.remove('active');
                viewDashboard.classList.add('active');
            }
        });
    }

    function obtenerToken() {
        if (typeof window.obtenerTokenSesion === 'function') {
            return window.obtenerTokenSesion();
        }
        try {
            const crudo = localStorage.getItem('cochera_sesion') || sessionStorage.getItem('cochera_sesion');
            if (!crudo) return null;
            const sesion = JSON.parse(crudo);
            return sesion && sesion.token ? sesion.token : null;
        } catch (e) {
            return null;
        }
    }

    async function cargarDatosAforo() {
        if (!parkingList) return;
        parkingList.innerHTML = '<div style="padding: 1.5rem; text-align: center; color: #6b7280;">Cargando estado de la cochera...</div>';

        try {
            const token = obtenerToken();
            const res = await fetch('/api/espacios', {
                headers: token ? { Authorization: `Bearer ${token}` } : {}
            });
            if (!res.ok) throw new Error('Error al obtener datos');
            const data = await res.json();

            const autosDisp = data.autos.disponibles;
            const autosRegDisp = data.autos.regularesDisponibles !== undefined ? data.autos.regularesDisponibles : autosDisp;
            const autosOcup = data.autos.ocupados;
            const autosRes = data.autos.reservasVigentes || 0;
            const totalAutos = data.autos.capacidad;

            const motosDisp = data.motos.disponibles;
            const motosOcup = data.motos.ocupados;
            const motosRes = data.motos.reservasVigentes || 0;
            const totalMotos = data.motos.capacidad;
            const discDisp = data.discapacidad ? data.discapacidad.disponibles : 0;
            const totalDisc = data.discapacidad ? data.discapacidad.capacidad : 1;

            const rolActual = window.sesionActual && window.sesionActual.rol;
            const esDueno = rolActual === 'DUENO' || rolActual === 'DUEÑO';
            if (cardCapacidad) {
                cardCapacidad.classList.toggle('hidden', !esDueno);
                if (esDueno) {
                    if (inputCapAutos) inputCapAutos.value = totalAutos;
                    if (inputCapMotos) inputCapMotos.value = totalMotos;
                    if (inputCapDiscapacidad) inputCapDiscapacidad.value = totalDisc;
                    actualizarHintDiscapacidad();
                }
            }

            // 1. Actualizar contadores de sectores (Autos y Motos)
            if (document.getElementById('autos-disponibles')) document.getElementById('autos-disponibles').textContent = autosDisp;
            if (document.getElementById('autos-ocupados')) document.getElementById('autos-ocupados').textContent = autosOcup;
            if (document.getElementById('autos-reservas')) document.getElementById('autos-reservas').textContent = autosRes;
            if (document.getElementById('autos-capacidad')) document.getElementById('autos-capacidad').textContent = totalAutos;
            if (document.getElementById('aforo-alerta-autos')) {
                document.getElementById('aforo-alerta-autos').classList.toggle('hidden', autosDisp > 0);
            }
            if (document.getElementById('motos-disponibles')) document.getElementById('motos-disponibles').textContent = motosDisp;
            if (document.getElementById('motos-ocupados')) document.getElementById('motos-ocupados').textContent = motosOcup;
            if (document.getElementById('motos-reservas')) document.getElementById('motos-reservas').textContent = motosRes;
            if (document.getElementById('motos-capacidad')) document.getElementById('motos-capacidad').textContent = totalMotos;
            if (document.getElementById('aforo-alerta-motos')) {
                document.getElementById('aforo-alerta-motos').classList.toggle('hidden', motosDisp > 0);
            }
            if (document.getElementById('autos-regulares-disponibles')) document.getElementById('autos-regulares-disponibles').textContent = autosRegDisp;
            if (document.getElementById('discapacidad-disponibles')) document.getElementById('discapacidad-disponibles').textContent = discDisp;
            if (document.getElementById('discapacidad-capacidad')) document.getElementById('discapacidad-capacidad').textContent = totalDisc;

            // 2. Barras de progreso de disponibilidad
            if (document.getElementById('progress-autos')) {
                document.getElementById('progress-autos').style.width = totalAutos > 0 ? `${(autosDisp / totalAutos) * 100}%` : '0%';
            }
            if (document.getElementById('progress-motos')) {
                document.getElementById('progress-motos').style.width = totalMotos > 0 ? `${(motosDisp / totalMotos) * 100}%` : '0%';
            }

            // 3. Renderizar listado de vehículos actualmente dentro (Placas ocupando)
            parkingList.innerHTML = '';
            const vehiculos = data.vehiculosActivos || [];

            if (vehiculos.length === 0) {
                parkingList.innerHTML = `
                    <div style="padding: 2rem 1rem; text-align: center; color: #6b7280; font-size: 0.95rem;">
                        No hay vehículos ocupando la cochera actualmente.
                    </div>
                `;
                return;
            }

            vehiculos.forEach(v => {
                const rowElement = document.createElement('div');
                rowElement.className = 'parking-list-row occupied';

                const esAuto = (v.tipo || '').toLowerCase().includes('auto');
                const icono = esAuto ? '🚗' : '🏍️';
                const esc = typeof window.escaparHtml === 'function' ? window.escaparHtml : (x) => String(x ?? '');
                const hora = typeof window.formatearHoraPeru === 'function'
                    ? window.formatearHoraPeru(v.horaIngreso, false)
                    : new Date(v.horaIngreso).toLocaleTimeString('es-PE', {
                        timeZone: 'America/Lima',
                        hour: '2-digit',
                        minute: '2-digit',
                        hourCycle: 'h23'
                    });

                const notaHtml = v.nota
                    ? `<div style="font-size: 0.78rem; color: #92400E; background: #FEF3C7; border-radius: 4px; padding: 2px 6px; margin-top: 4px; display: inline-block;">Nota: ${esc(v.nota)}</div>`
                    : '';

                rowElement.innerHTML = `
                    <div class="row-left-group" style="display: flex; align-items: center; gap: 12px;">
                        <span class="spot-icon" style="font-size: 1.4rem;">${icono}</span>
                        <div>
                            <div class="spot-id-badge mono" style="font-size: 1.1rem; font-weight: 700; color: #111827; letter-spacing: 0.5px;">${esc(v.placa)}${v.esPreferencial ? ` <span class="badge badge-primary" style="font-size:0.7rem;vertical-align:middle;">♿ Preferencial</span>${v.verificacionConadis === 'VERIFICADO' ? ' <span class="badge badge-success" style="font-size:0.65rem;vertical-align:middle;">CONADIS verificado</span>' : ' <span class="badge badge-warning" style="font-size:0.65rem;vertical-align:middle;">CONADIS pendiente</span>'}` : ''}</div>
                            <div style="font-size: 0.8rem; color: #6b7280; font-weight: normal; margin-top: 2px;">${esc(v.tipo)} · Entrada: ${esc(hora)}</div>
                            ${notaHtml}
                        </div>
                    </div>
                    <span class="status-indicator-pill occupied">Ocupando</span>
                `;

                parkingList.appendChild(rowElement);
            });

        } catch (error) {
            console.error('Error al cargar datos del aforo:', error);
            parkingList.innerHTML = '<div style="padding: 1.5rem; text-align: center; color: #ef4444;">No se pudo cargar la información del aforo.</div>';
        }
    }

    if (formCapacidad) {
        formCapacidad.addEventListener('submit', async (e) => {
            e.preventDefault();
            const capacidadAutos = Number(inputCapAutos ? inputCapAutos.value : 0);
            const capacidadMotos = Number(inputCapMotos ? inputCapMotos.value : 0);
            const capacidadDiscapacidad = Number(inputCapDiscapacidad ? inputCapDiscapacidad.value : 0);
            const minA120 = calcularMinimoA120Client(capacidadAutos);
            if (!Number.isInteger(capacidadAutos) || capacidadAutos < 1 || capacidadAutos > 5000 || !Number.isInteger(capacidadMotos) || capacidadMotos < 1 || capacidadMotos > 5000) {
                if (typeof window.mostrarToast === 'function') {
                    window.mostrarToast('Ingrese capacidades enteras válidas entre 1 y 5000.', true);
                }
                return;
            }
            if (capacidadAutos > 1 && capacidadDiscapacidad >= capacidadAutos) {
                if (typeof window.mostrarToast === 'function') {
                    window.mostrarToast('Debe reservar al menos 1 espacio para automóviles regulares (accesibles no puede ser 100% del aforo).', true);
                }
                return;
            }
            if (!Number.isInteger(capacidadDiscapacidad) || capacidadDiscapacidad < minA120 || capacidadDiscapacidad > capacidadAutos) {
                if (typeof window.mostrarToast === 'function') {
                    window.mostrarToast(`Espacios accesibles (Ley 29973 / A.120): mínimo ${minA120} y máximo ${capacidadAutos}.`, true);
                }
                return;
            }
            if (btnGuardarCapacidad) {
                btnGuardarCapacidad.classList.add('loading');
                btnGuardarCapacidad.disabled = true;
            }
            try {
                const token = obtenerToken();
                const res = await fetch('/api/espacios/capacidad', {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        ...(token ? { Authorization: `Bearer ${token}` } : {})
                    },
                    body: JSON.stringify({ capacidadAutos, capacidadMotos, capacidadDiscapacidad })
                });
                const body = await res.json().catch(() => ({}));
                if (!res.ok) {
                    throw new Error(body.error || 'No se pudo actualizar la capacidad.');
                }
                if (typeof window.mostrarToast === 'function') {
                    window.mostrarToast(body.mensaje || 'Capacidad actualizada correctamente.');
                }
                await cargarDatosAforo();
            } catch (err) {
                if (typeof window.mostrarToast === 'function') {
                    window.mostrarToast(err.message, true);
                }
            } finally {
                if (btnGuardarCapacidad) {
                    btnGuardarCapacidad.classList.remove('loading');
                    btnGuardarCapacidad.disabled = false;
                }
            }
        });
    }
});
