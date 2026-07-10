let appState = null;
let pollingTimer = null;
let ws = null;
let wsReconnectTimer = null;

const DEFAULT_CONFIG = Object.freeze({
    backendHttpUrl: '',
    backendWsUrl: '',
    apiPollingEnabled: true,
    webSocketEnabled: true,
    pollingIntervalMs: 300,
    webSocketReconnectMs: 1500
});

function getConfig() {
    const custom = window.DIGITAL_TWIN_CONFIG || {};
    return {
        ...DEFAULT_CONFIG,
        ...custom,
        backendHttpUrl: normalizeBaseUrl(custom.backendHttpUrl || ''),
        backendWsUrl: normalizeWsUrl(custom.backendWsUrl || '')
    };
}

function normalizeBaseUrl(value) {
    return String(value || '').trim().replace(/\/+$/, '');
}

function normalizeWsUrl(value) {
    return String(value || '').trim().replace(/\/+$/, '');
}

function buildApiUrl(path) {
    const { backendHttpUrl } = getConfig();
    return `${backendHttpUrl}${path}`;
}

function buildWebSocketUrl() {
    const { backendWsUrl, backendHttpUrl } = getConfig();

    if (backendWsUrl) {
        return backendWsUrl.endsWith('/ws') ? backendWsUrl : `${backendWsUrl}/ws`;
    }

    if (backendHttpUrl) {
        const url = new URL(backendHttpUrl);
        url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
        url.pathname = `${url.pathname.replace(/\/$/, '')}/ws`;
        url.search = '';
        url.hash = '';
        return url.toString();
    }

    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${location.host}/ws`;
}

export function initPlcClient(state) {
    appState = state;

    const config = getConfig();
    console.log('[PLC CLIENT] Part 9.3 aktif: API polling + WebSocket optional');
    console.log('[PLC CLIENT] Backend HTTP:', config.backendHttpUrl || '(same origin)');
    console.log('[PLC CLIENT] Backend WS:', buildWebSocketUrl());

    if (config.apiPollingEnabled) startApiPolling();
    if (config.webSocketEnabled) startWebSocket();
}

export async function writeCommandWord(value) {
    const payload = await postJson('/api/write-command', { value });

    if (payload?.ok && appState) {
        appState.commandWord = Number(value);
        appState.requestedDirection = value === 15 ? 'CW' : value === 2063 ? 'CCW' : 'STOP';
        appState.pendingDirection = appState.requestedDirection;

        if (value === 2 || value === 134) {
            appState.isRunning = false;
            appState.direction = 'STOP';
        }
    }

    return payload;
}

export async function writeFrequencyHz(value) {
    return postJson('/api/write-frequency', { value });
}

export async function writeRawRegister(address, value) {
    return postJson('/api/write-register', { address, value });
}

export async function fetchTelemetryNow() {
    try {
        const res = await fetch(buildApiUrl('/api/plc-data'), {
            method: 'GET',
            cache: 'no-store'
        });

        const payload = await parseJsonResponse(res);

        if (!payload.ok && payload.error) {
            throw new Error(payload.error);
        }

        updateStateFromPLC(payload.data);
        return payload.data;
    } catch (err) {
        console.warn('[PLC CLIENT] Gagal ambil data PLC:', err.message);

        if (appState) {
            appState.plcConnected = false;
            appState.lastPlcError = err.message;
        }

        return null;
    }
}

function startApiPolling() {
    const { pollingIntervalMs } = getConfig();
    clearInterval(pollingTimer);
    fetchTelemetryNow();
    pollingTimer = setInterval(fetchTelemetryNow, Math.max(100, Number(pollingIntervalMs) || 300));
}

function startWebSocket() {
    const config = getConfig();
    if (!config.webSocketEnabled) return;

    try {
        ws = new WebSocket(buildWebSocketUrl());

        ws.onopen = () => {
            console.log('[PLC CLIENT] WebSocket connected');
            if (appState) appState.webSocketConnected = true;

            ws.send(JSON.stringify({ type: 'readNow' }));
        };

        ws.onmessage = (event) => {
            try {
                const msg = JSON.parse(event.data);

                if (msg.type === 'telemetry') {
                    updateStateFromPLC(msg.data);
                }

                if (msg.type === 'error') {
                    console.error('[PLC CLIENT] Server WS error:', msg.message);
                }
            } catch (err) {
                console.warn('[PLC CLIENT] WS parse error:', err.message);
            }
        };

        ws.onclose = () => {
            if (appState) appState.webSocketConnected = false;

            clearTimeout(wsReconnectTimer);
            wsReconnectTimer = setTimeout(
                startWebSocket,
                Math.max(500, Number(config.webSocketReconnectMs) || 1500)
            );
        };

        ws.onerror = () => {
            if (appState) appState.webSocketConnected = false;
        };
    } catch (err) {
        console.warn('[PLC CLIENT] Tidak bisa start WebSocket:', err.message);
    }
}

async function postJson(path, body) {
    try {
        const res = await fetch(buildApiUrl(path), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });

        const payload = await parseJsonResponse(res);

        if (!payload.ok) {
            throw new Error(payload.error || 'Request gagal');
        }

        if (payload.telemetry) {
            updateStateFromPLC(payload.telemetry);
        }

        return payload;
    } catch (err) {
        console.error(`[PLC CLIENT] POST ${path} gagal:`, err.message);

        if (appState) {
            appState.plcConnected = false;
            appState.lastPlcError = err.message;
        }

        return { ok: false, error: err.message };
    }
}

async function parseJsonResponse(response) {
    const contentType = response.headers.get('content-type') || '';

    if (!contentType.includes('application/json')) {
        const body = await response.text();
        const preview = body.trim().slice(0, 120);
        throw new Error(
            `Backend mengembalikan HTTP ${response.status}, bukan JSON${preview ? `: ${preview}` : ''}`
        );
    }

    const payload = await response.json();

    if (!response.ok) {
        throw new Error(payload?.error || `HTTP ${response.status}`);
    }

    return payload;
}

function updateStateFromPLC(data) {
    if (!appState || !data) return;

    appState.plcConnected = Boolean(data.plcConnected);
    appState.lastPlcError = data.lastError || null;

    // DISPLAY UTAMA:
    // actualFreqHz dari server mengikuti REG.ACTUAL_OUTPUT.
    // Default: %MW200. Jadi kalau %MW200 = 20, web menampilkan Actual = 20.0.
    appState.actualFrequencyHz = Number(data.actualFreqHz || 0);
    appState.actualOutput = Number(data.actualOutput ?? data.actualFreqHz ?? 0);

    appState.appliedFrequencyHz = Number(data.setpointHz ?? appState.appliedFrequencyHz ?? 0);
    appState.refFrequencyHz = Number(data.refFreqHz || 0);
    appState.actualFreqFromVfdHz = Number(data.actualFreqFromVfdHz || 0);

    appState.vfdStatus = Number(data.vfdStatus || 0);
    appState.inputVoltage = Number(data.inputVoltage || 0);
    appState.actualRpm = Number(data.encoderRpm || 0);
    appState.rawModbus = data.raw || {};
    appState.commandWord = Number(data.commandWord ?? appState.commandWord ?? 0);

    if (data.direction && data.direction !== 'STOP') {
        appState.direction = data.direction;
        appState.requestedDirection = data.direction;
        appState.pendingDirection = data.direction;
        appState.isRunning = true;
    } else if (Math.abs(appState.actualFrequencyHz) < 0.05) {
        appState.direction = 'STOP';
        appState.isRunning = false;
    }

    if (appState.plcConnected) {
        const directionSign = appState.direction === 'CCW' ? -1 : 1;
        appState.speed = (Math.abs(appState.actualFrequencyHz) / 50) * directionSign;

        if (appState.appliedFrequencyHz > 0) {
            appState.speedErrorPct =
                Math.abs(appState.appliedFrequencyHz - Math.abs(appState.actualFrequencyHz))
                / appState.appliedFrequencyHz * 100;
        } else {
            appState.speedErrorPct = 0;
        }

        appState.isStable =
            appState.isRunning &&
            Math.abs(appState.actualFrequencyHz) > 0 &&
            appState.speedErrorPct < 5;
    }
}
