# Frontend Digital Twin — Part 8.4.1 + Integrasi Part 9.3

Folder ini berisi bagian frontend lengkap dari proyek asli dan siap dipisahkan dari `server.js`.
Frontend mempertahankan tampilan dashboard, scene Three.js, model GLB, animasi motor/encoder/PSU, sistem kabel, UI kontrol, serta client REST API dan WebSocket.

## Struktur

- `index.html` — tampilan utama Digital Twin.
- `cable_editor.html` — workspace editor jalur kabel.
- `config.js` — alamat backend lokal/Tailscale.
- `js/` — seluruh modul frontend asli.
- `assets/models/` — seluruh model GLB yang digunakan proyek.
- `assets/textures/` — tempat tekstur tambahan.
- `vercel.json` — konfigurasi static deployment Vercel.

## Mengatur alamat backend

Buka `config.js`, kemudian isi hostname backend lokal yang telah diekspos secara aman melalui Tailscale Serve.

```js
window.DIGITAL_TWIN_CONFIG = Object.freeze({
    backendHttpUrl: 'https://laptop-server.nama-tailnet.ts.net',
    backendWsUrl: 'wss://laptop-server.nama-tailnet.ts.net/ws',
    apiPollingEnabled: true,
    webSocketEnabled: true,
    pollingIntervalMs: 300,
    webSocketReconnectMs: 1500
});
```

Jika kedua URL dikosongkan, frontend memakai origin yang sama. Mode ini mempertahankan kompatibilitas dengan susunan proyek lama ketika frontend masih disajikan langsung oleh `server.js`.

## Menjalankan frontend secara lokal

Jangan membuka `index.html` langsung dengan skema `file://`. Jalankan static web server dari folder ini, misalnya:

```bash
python -m http.server 5500
```

Kemudian buka:

```text
http://localhost:5500
```

## Deploy ke Vercel

Jadikan folder ini sebagai root project Vercel. Proyek tidak membutuhkan proses build karena seluruh frontend berupa static HTML, JavaScript ES module, dan aset GLB.

## Persyaratan backend terpisah

Karena frontend Vercel dan backend lokal memakai origin berbeda, `server.js` perlu:

1. Mengizinkan domain frontend melalui CORS untuk endpoint REST `/api/*`.
2. Tetap menyediakan WebSocket pada path `/ws`.
3. Diakses melalui HTTPS/WSS agar tidak diblokir oleh halaman Vercel yang menggunakan HTTPS.
4. Menjaga endpoint dan bentuk data Part 9.3 tetap sama.

Backend tidak disertakan di folder ini.
"# frontend-TA" 
