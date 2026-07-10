/*
 * Konfigurasi koneksi frontend Digital Twin ke backend lokal.
 *
 * Untuk deploy Vercel + Tailscale Serve, isi backendHttpUrl dan backendWsUrl
 * menggunakan hostname HTTPS/WSS perangkat server lokal, misalnya:
 *   backendHttpUrl: 'https://laptop-server.nama-tailnet.ts.net'
 *   backendWsUrl:   'wss://laptop-server.nama-tailnet.ts.net/ws'
 *
 * Bila dikosongkan, frontend memakai origin yang sama dengan halaman web.
 * Ini mempertahankan kompatibilitas saat frontend dan backend dijalankan
 * bersama melalui server.js seperti pada paket asli.
 */
window.DIGITAL_TWIN_CONFIG = Object.freeze({
    backendHttpUrl: '',
    backendWsUrl: '',
    apiPollingEnabled: true,
    webSocketEnabled: true,
    pollingIntervalMs: 300,
    webSocketReconnectMs: 1500
});
