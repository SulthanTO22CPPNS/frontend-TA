import { writeCommandWord, writeFrequencyHz } from './plcClient.js';

export function initUIController({ state, scene, applyThemeToScene }) {
    state.pendingFrequencyHz = state.pendingFrequencyHz ?? 10;
    state.uiMode = state.uiMode ?? 'SIMULATION';
    state.serverConnected = state.serverConnected ?? true;
    state.plcConnected = state.plcConnected ?? false;
    state.dataSource = state.dataSource ?? 'LOCAL MODEL';
    state.vfdStatus = state.vfdStatus ?? 0;
    state.referenceFrequencyHz = state.referenceFrequencyHz ?? 0;

    window.startMotor = function(direction) {
        if (!['CW', 'CCW'].includes(direction)) return;

        state.requestedDirection = direction;
        state.pendingDirection = direction;
        state.direction = direction;
        state.isRunning = true;
        state.appliedFrequencyHz = Math.max(10, Number(state.appliedFrequencyHz || state.pendingFrequencyHz || 10));
        state.referenceFrequencyHz = state.appliedFrequencyHz;
        state.commandWord = direction === 'CW' ? 15 : 2063;
        state.isStable = false;

        // Part 9 tetap aktif: tulis setpoint terlebih dahulu, lalu command ke PLC/API.
        writeFrequencyHz(state.appliedFrequencyHz);
        writeCommandWord(state.commandWord);
    };

    window.stopMotor = function() {
        state.isRunning = false;
        state.requestedDirection = 'STOP';
        state.pendingDirection = 'STOP';
        state.direction = 'STOP';
        state.appliedFrequencyHz = 0;
        state.referenceFrequencyHz = 0;
        state.commandWord = 2;
        state.canApplyFrequency = true;

        writeCommandWord(2);
    };

    window.resetMotorFault = function() {
        state.commandWord = 134;
        state.isRunning = false;
        state.requestedDirection = 'STOP';
        state.pendingDirection = 'STOP';
        state.direction = 'STOP';
        state.appliedFrequencyHz = 0;
        state.actualFrequencyHz = 0;
        state.actualRpm = 0;
        state.speedErrorPct = 0;
        state.isStable = false;
        state.canApplyFrequency = true;
        state.systemFault = false;
        state.vfdStatus = 0;
        state.referenceFrequencyHz = 0;

        writeCommandWord(134);
    };

    window.updateFreq = function(val) {
        const parsed = clampFrequency(val);
        state.pendingFrequencyHz = parsed;
        const freqLabel = document.getElementById('freqLabel');
        if (freqLabel) freqLabel.innerText = parsed;
    };

    window.applyFrequencySetpoint = function() {
        state.appliedFrequencyHz = clampFrequency(state.pendingFrequencyHz);
        state.referenceFrequencyHz = state.appliedFrequencyHz;
        state.isStable = false;

        writeFrequencyHz(state.appliedFrequencyHz);

        if (state.isRunning && state.requestedDirection !== 'STOP') {
            state.pendingDirection = state.requestedDirection;
            state.commandWord = state.requestedDirection === 'CW' ? 15 : 2063;

            // Tetap kirim ulang command agar kondisi run bertahan setelah setpoint berubah.
            writeCommandWord(state.commandWord);
        }
    };

    window.toggleTheme = function() {
        document.body.classList.toggle('light-mode');
        applyThemeToScene(scene, document.body.classList.contains('light-mode'));
    };

    window.togglePanelCollapse = function(panelId, triggerButton = null) {
        const panel = document.getElementById(panelId);
        if (!panel) return;

        panel.classList.toggle('collapsed');

        const button = triggerButton ?? panel.querySelector('.icon-btn:last-of-type');
        const icon = button?.querySelector('i');
        if (icon) {
            const collapsed = panel.classList.contains('collapsed');
            icon.classList.toggle('fa-minus', !collapsed);
            icon.classList.toggle('fa-plus', collapsed);
        }
    };

    const slider = document.getElementById('freqInput');
    if (slider) {
        slider.min = '10';
        slider.max = '50';
        slider.step = '1';
        slider.value = String(state.pendingFrequencyHz);
    }

    const freqLabel = document.getElementById('freqLabel');
    if (freqLabel) freqLabel.innerText = String(state.pendingFrequencyHz);

    setInterval(() => syncUiFromState(state), 120);
    syncUiFromState(state);
}

function syncUiFromState(state) {
    const statusText = document.getElementById('statusText');
    const uiLed = document.getElementById('uiLed');
    const directionText = document.getElementById('directionText');
    const stabilityText = document.getElementById('stabilityText');
    const machineStateMini = document.getElementById('machineStateMini');
    const setpointVal = document.getElementById('setpointVal');
    const actualFreqVal = document.getElementById('actualFreqVal');
    const encoderRpmVal = document.getElementById('encoderRpmVal');
    const errorVal = document.getElementById('errorVal');
    const commandWordVal = document.getElementById('commandWordVal');
    const inputVoltageVal = document.getElementById('inputVoltageVal');
    const slider = document.getElementById('freqInput');
    const applyBtn = document.getElementById('applyBtn');
    const applyHint = document.getElementById('applyHint');

    const machineLabel = getMachineLabel(state);

    if (statusText) {
        statusText.innerText = machineLabel;
        statusText.className = getMachineClass(state);
    }

    if (machineStateMini) {
        machineStateMini.innerText = machineLabel;
        machineStateMini.className = 'section-caption';
    }

    if (uiLed) {
        uiLed.className = 'led-indicator';
        if (state.systemFault) uiLed.classList.add('led-off');
        else if (state.isRunning && state.isStable) uiLed.classList.add('led-on');
        else if (state.isRunning) uiLed.classList.add('led-waiting');
        else uiLed.classList.add('led-off');
    }

    if (directionText) directionText.innerText = state.isRunning ? (state.direction || state.pendingDirection || '-') : '-';

    if (stabilityText) {
        if (state.systemFault) {
            stabilityText.innerText = 'FAULT';
            stabilityText.className = 'status-text-stopped';
        } else if (!state.isRunning) {
            stabilityText.innerText = 'WAITING';
            stabilityText.className = 'status-text-waiting';
        } else if (state.isStable) {
            stabilityText.innerText = 'STABLE (<5%)';
            stabilityText.className = 'status-text-running';
        } else {
            stabilityText.innerText = 'RAMPING';
            stabilityText.className = 'status-text-waiting';
        }
    }

    if (setpointVal) setpointVal.innerText = Number(state.appliedFrequencyHz || 0).toFixed(0);
    if (actualFreqVal) actualFreqVal.innerText = Number(state.actualFrequencyHz || 0).toFixed(1);
    if (encoderRpmVal) encoderRpmVal.innerText = String(Math.abs(Math.round(state.actualRpm || 0)));
    if (errorVal) errorVal.innerText = Number(state.speedErrorPct || 0).toFixed(1);
    if (commandWordVal) commandWordVal.innerText = String(state.commandWord ?? 0);
    if (inputVoltageVal) inputVoltageVal.innerText = String(Math.round(state.inputVoltage ?? 220));

    updateModeBanner(state);
    updateConnectionStates(state);
    updateRegisterSnapshot(state);

    const sliderEnabled = (!state.isRunning || state.isStable) && !state.systemFault;
    if (slider) slider.disabled = !sliderEnabled;
    if (applyBtn) applyBtn.disabled = !sliderEnabled;

    if (applyHint) {
        applyHint.innerText = sliderEnabled
            ? 'Setpoint dapat diubah saat motor berhenti atau putaran sudah stabil.'
            : 'Slider terkunci saat transisi arah atau sampai putaran stabil.';
    }
}

function updateModeBanner(state) {
    const banner = document.getElementById('modeBanner');
    const title = document.getElementById('modeTitle');
    const hint = document.getElementById('modeHint');
    const tag = document.getElementById('modeTag');
    const icon = document.getElementById('modeIcon');

    const mode = String(state.uiMode || 'SIMULATION').toUpperCase();
    if (!banner || !title || !hint || !tag || !icon) return;

    banner.classList.remove('mode-live', 'mode-monitor');

    if (mode === 'LIVE CONTROL') {
        banner.classList.add('mode-live');
        title.innerText = 'LIVE CONTROL MODE';
        hint.innerText = 'Monitoring dan kendali PLC fisik aktif';
        tag.innerText = 'PLC LIVE';
        icon.className = 'fas fa-tower-broadcast';
    } else if (mode === 'LIVE MONITORING') {
        banner.classList.add('mode-monitor');
        title.innerText = 'LIVE MONITORING MODE';
        hint.innerText = 'Data PLC fisik ditampilkan tanpa kendali';
        tag.innerText = 'VIEW ONLY';
        icon.className = 'fas fa-eye';
    } else {
        title.innerText = 'SIMULATION MODE';
        hint.innerText = 'Model visual lokal • belum terhubung PLC fisik';
        tag.innerText = 'DEMO';
        icon.className = 'fas fa-cube';
    }
}

function updateConnectionStates(state) {
    setConnectionState('serverConnState', state.serverConnected, 'ONLINE', 'OFFLINE');

    if (state.plcConnected) {
        setConnectionState('plcConnState', true, 'CONNECTED', 'OFFLINE');
        setConnectionState('dataConnState', true, 'LIVE DATA', 'OFFLINE');
    } else {
        setConnectionState('plcConnState', 'sim', 'SIMULATED', 'OFFLINE');
        setConnectionState('dataConnState', 'sim', state.dataSource || 'LOCAL MODEL', 'OFFLINE');
    }
}

function setConnectionState(elementId, state, positiveText, negativeText) {
    const element = document.getElementById(elementId);
    if (!element) return;

    element.className = 'connection-state';

    if (state === true) {
        element.classList.add('state-online');
        element.innerHTML = `<i class="connection-dot"></i>${positiveText}`;
    } else if (state === 'sim') {
        element.classList.add('state-sim');
        element.innerHTML = `<i class="connection-dot"></i>${positiveText}`;
    } else {
        element.classList.add('state-offline');
        element.innerHTML = `<i class="connection-dot"></i>${negativeText}`;
    }
}

function updateRegisterSnapshot(state) {
    const set = (id, value) => {
        const element = document.getElementById(id);
        if (element) element.innerText = String(value);
    };

    const setpointHz = Number(state.appliedFrequencyHz || 0);
    const actualHz = Number(state.actualFrequencyHz || 0);
    const refHz = Number(state.referenceFrequencyHz ?? state.refFrequencyHz ?? setpointHz);
    const vfdStatus = Number(state.vfdStatus ?? (state.isRunning ? 1 : 0));

    set('regCmdVal', Math.round(Number(state.commandWord || 0)));
    set('regFreqVal', Math.round(setpointHz * 10));
    set('regStatusVal', Math.round(vfdStatus));
    set('regActualVal', Math.round(actualHz * 10));
    set('regRefVal', Math.round(refHz * 10));
    set('regVoltVal', Math.round(Number(state.inputVoltage ?? 220)));
    set('regRpmVal', Math.round(Number(state.actualRpm || 0)));
}

function getMachineLabel(state) {
    if (state.systemFault) return 'FAULT';
    if (state.isRunning && state.isStable) return 'RUNNING';
    if (state.isRunning) return 'RAMPING';
    return 'STOPPED';
}

function getMachineClass(state) {
    if (state.systemFault || !state.isRunning) return 'status-text-stopped';
    if (state.isStable) return 'status-text-running';
    return 'status-text-waiting';
}

function clampFrequency(value) {
    const parsed = Number(value);
    if (Number.isNaN(parsed)) return 10;
    return Math.min(50, Math.max(10, Math.round(parsed)));
}
