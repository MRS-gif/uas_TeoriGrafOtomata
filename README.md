# FSM Simulator — Simulasi Visual DFA & NFA

Aplikasi web interaktif untuk **mendefinisikan, memvisualisasikan, dan menguji** Finite State Machine
(DFA maupun NFA, termasuk NFA dengan transisi ε) langsung di browser. Diagram state digambar
secara otomatis dalam bentuk SVG, node bisa digeser, dan simulasi string dapat dijalankan
**langkah demi langkah** dengan sorotan visual pada state aktif.

Seluruh aplikasi berjalan di sisi klien: **HTML + CSS + JavaScript murni, tanpa backend, tanpa
dependency, tanpa proses build** — sehingga bisa langsung diunggah ke GitHub Pages, Vercel, atau Netlify.

---

## Daftar Isi

1. [Fitur](#fitur)
2. [Struktur Proyek](#struktur-proyek)
3. [Menjalankan Secara Lokal](#menjalankan-secara-lokal)
4. [Cara Mendefinisikan Mesin](#cara-mendefinisikan-mesin)
5. [Cara Memakai Simulator](#cara-memakai-simulator)
6. [Notasi Diagram](#notasi-diagram)
7. [Format String Uji](#format-string-uji)
8. [Validasi & Peringatan](#validasi--peringatan)
9. [Deploy](#deploy)
   - [GitHub Pages](#1-github-pages)
   - [Vercel](#2-vercel)
   - [Netlify](#3-netlify)
10. [Catatan Teknis](#catatan-teknis)

---

## Fitur

### 1. Panel input definisi mesin (tupel formal)
- Lima kolom terpisah untuk **himpunan state (Q)**, **state awal (q₀)**, **state akhir (F)**,
  **alfabet (Σ)**, dan **fungsi transisi (δ)**.
- Fungsi transisi mendukung **transisi deterministik** maupun **non-deterministik**
  (satu state + satu simbol → banyak tujuan) serta **transisi ε/lambda**.
- Tiga **preset siap pakai**: DFA (jumlah `a` genap), NFA (diakhiri `ab`), dan NFA dengan ε (`a* ∪ b*`).
- Tombol **Build / Render FSM** untuk memvalidasi input dan langsung memperbarui diagram.
- Pesan **validasi/error** yang eksplisit (state awal di luar Q, simbol transisi di luar Σ,
  state tujuan tak terdaftar, alfabet memuat ε, baris transisi salah format, dll.)
  serta **peringatan** non-fatal (state tidak terjangkau, DFA parsial, tak ada state akhir).

### 2. Visualisasi diagram grafis interaktif
- Diagram **SVG** yang dirender otomatis dengan tata letak *force-directed* otomatis
  (beberapa kandidat tata letak diuji, dipilih yang paling sedikit persilangan tepi).
- Node **lingkaran tunggal** untuk state biasa dan **lingkaran ganda** untuk state akhir.
- **Panah masuk** khusus ke state awal.
- **Panah transisi** antar state, termasuk **self-loop** dan **transisi berlawanan arah**
  yang dipisah menjadi dua kurva agar tidak bertumpuk; simbol yang sama digabung pada satu
  label (mis. `a, b`) supaya terbaca jelas.
- Node dapat **digeser (drag)** untuk merapikan tata letak; tersedia juga zoom (scroll / tombol),
  pan (seret latar), tombol **Fit**, dan **Tata ulang**.

### 3. Simulator pengujian string langkah demi langkah
- Kolom **string uji** dengan **tape visual**: tiap simbol ditampilkan sebagai sel berindeks,
  sel yang sedang diproses disorot dan ditandai posisinya.
- Tombol kontrol: **Start / Reset**, **Step Backward (←)**, **Step Forward (→)**, dan **Run All**
  (dengan opsi animasi jeda singkat antar langkah).
- **Sorotan visual** pada state aktif (mendukung **himpunan** state aktif untuk NFA) dan pada
  transisi yang baru saja dilalui.
- **Riwayat langkah (step trace)** berbentuk tabel — klik salah satu baris untuk melompat
  ke langkah tersebut.
- **Status hasil yang tegas**: `ACCEPTED` / `REJECTED` beserta alasannya
  (apakah ada state aktif yang termasuk state akhir, atau himpunan state aktif menjadi kosong).

---

## Struktur Proyek

```
projek_uas/
├── index.html            # Halaman tunggal: panel input, diagram, panel simulator
├── css/
│   └── style.css         # Seluruh gaya tampilan + layout responsif
├── js/
│   ├── presets.js        # Contoh mesin siap pakai (DFA, NFA, NFA + ε)
│   ├── model.js          # Parsing & validasi definisi mesin, δ, ε-closure
│   ├── layout.js         # Algoritma tata letak otomatis node diagram
│   ├── graph.js          # Renderer SVG + interaksi (drag, zoom, pan, highlight)
│   ├── simulator.js      # Mesin simulasi langkah demi langkah
│   └── app.js            # Penghubung UI: form, diagram, dan simulator
└── README.md
```

Modul-modul JavaScript saling terhubung melalui satu namespace global `window.FSM`
(`FSM.model`, `FSM.layout`, `FSM.Graph`, `FSM.Simulator`). Pendekatan ini dipilih agar
proyek dapat dibuka langsung dari sistem berkas **tanpa server dan tanpa build step**.

---

## Menjalankan Secara Lokal

Pilih salah satu cara berikut.

**Cara 1 — paling cepat (tanpa alat tambahan)**

Buka berkas `index.html` dengan klik ganda, atau melalui menu *File → Open* di browser.
Aplikasi langsung berjalan karena tidak memakai ES Module dan tidak ada proses build.

**Cara 2 — web server lokal (disarankan untuk pengembangan)**

```bash
# Python 3
python -m http.server 5173

# atau Node.js
npx serve .
```

Lalu buka `http://localhost:5173`.

**Cara 3 — VS Code Live Server**

Pasang ekstensi *Live Server*, klik kanan `index.html`, pilih **Open with Live Server**.
Setiap perubahan berkas akan otomatis dimuat ulang di browser.

> Tidak ada `npm install` yang diperlukan. Aplikasi hanya membutuhkan browser modern
> (Chrome, Edge, Firefox, atau Safari versi terkini).

---

## Cara Mendefinisikan Mesin

Isi lima kolom berikut, lalu klik **Build / Render FSM**.

| Kolom | Keterangan | Contoh |
| --- | --- | --- |
| **Himpunan State** | Daftar semua state. | `q0, q1, q2` |
| **State Awal** | Tepat satu state, harus ada di himpunan state. | `q0` |
| **State Akhir** | Boleh kosong (berarti bahasa mesin kosong). Boleh lebih dari satu. | `q2` atau `q1, q2` |
| **Simbol Input (Σ)** | Daftar simbol alfabet. Jangan menyertakan ε di sini. | `a, b` atau `0, 1` |
| **Fungsi Transisi (δ)** | Satu transisi per baris (lihat di bawah). | `q0, a -> q1` |

### Format fungsi transisi

```
state, simbol -> tujuan
```

- Beberapa tujuan untuk simbol yang sama dipisah koma → **NFA**:
  `q0, a -> q0, q1`
- Transisi **ε/lambda** ditulis dengan `ε`, `eps`, `epsilon`, `λ`, atau `lambda`:
  `s0, ε -> s1`
- Pemisah antara state dan simbol boleh koma **atau** spasi: `q0, a -> q1` ≡ `q0 a -> q1`
- Tanda panah yang diterima: `->`, `-->`, `=>`, `→`. Beberapa transisi boleh ditulis dalam
  satu baris dengan pemisah `;`.
- Komentar diawali `#` (sisa baris diabaikan).
- Baris kosong diabaikan.

Contoh lengkap (NFA dengan ε):

```
q0, 0 -> q0, q1
q1, 1 -> q2
q2, ε -> q0
q2, 1 -> q2      # state akhir
```

### Contoh 1 — DFA: string dengan jumlah `a` genap

```
Himpunan State : q0, q1
State Awal     : q0
State Akhir    : q0
Alfabet        : a, b
Fungsi Transisi:
  q0, a -> q1
  q1, a -> q0
  q0, b -> q0
  q1, b -> q1
```

### Contoh 2 — NFA: string diakhiri `ab`

```
Himpunan State : q0, q1, q2
State Awal     : q0
State Akhir    : q2
Alfabet        : a, b
Fungsi Transisi:
  q0, a -> q0, q1
  q0, b -> q0
  q1, b -> q2
```

### Contoh 3 — NFA dengan ε: bahasa `a* ∪ b*`

```
Himpunan State : s0, s1, s2, s3
State Awal     : s0
State Akhir    : s3
Alfabet        : a, b
Fungsi Transisi:
  s0, ε -> s1
  s0, ε -> s2
  s1, a -> s1
  s2, b -> s2
  s1, ε -> s3
  s2, ε -> s3
```

Ketiga contoh di atas tersedia satu klik melalui tombol preset di panel **1. Definisi Mesin**.

---

## Cara Memakai Simulator

1. Klik **Build / Render FSM** sampai muncul pesan *Definisi mesin valid*.
2. Ketik string yang ingin diuji pada kolom **String Uji** (mis. `aabb`). Simulasi otomatis
   di-reset ke posisi awal setiap kali string diubah.
3. Gunakan tombol kontrol:

   | Tombol | Fungsi |
   | --- | --- |
   | **Start / Reset** | Mengembalikan simulasi ke posisi awal (menghitung ε-closure dari state awal). |
   | **Step Forward** | Membaca 1 simbol berikutnya: menghitung `ε-closure(δ(state aktif, simbol))`. |
   | **Step Back** | Membatalkan 1 langkah terakhir. |
   | **Run All** | Menjalankan hingga akhir string; centang **Animasi** untuk melihat jeda antar langkah. |

4. Amati **sorotan** pada diagram (state aktif berwarna kuning, panah yang dilalui berwarna
   oranye), **tape** di bawah kolom string, dan tabel **Riwayat Langkah**.
5. Baca hasil akhir pada banner: **ACCEPTED** atau **REJECTED** beserta alasan detailnya.

### Pintasan keyboard

| Tombol | Aksi |
| --- | --- |
| `→` | Step Forward |
| `←` | Step Back |
| `R` | Start / Reset |
| `F` | Fit diagram ke layar |
| `Enter` (di kolom string uji) | Run All |

Pintasan hanya aktif ketika fokus tidak berada di kolom input teks.

---

## Notasi Diagram

| Elemen | Arti |
| --- | --- |
| Lingkaran tunggal | State biasa |
| **Lingkaran ganda** | State akhir (*accepting state*) |
| Panah pendek tanpa asal di sisi kiri node | Menunjuk ke **state awal** |
| Panah berlabel | Transisi; label berisi satu atau beberapa simbol (mis. `a, b`) |
| Loop pada node | Transisi dari state ke dirinya sendiri (*self-loop*) |
| Dua kurva berlawanan | Transisi dua arah antar dua state yang sama |
| Node kuning | State aktif pada langkah simulasi saat ini |
| Panah oranye | Transisi yang baru saja dilalui |

---

## Format String Uji

- Jika alfabet berupa **satu karakter**, cukup tulis string apa adanya: `aabb`.
  Setiap karakter otomatis dibaca sebagai satu simbol.
- Jika alfabet memuat **simbol multi-karakter** (mis. `id`, `+`), pisahkan token dengan
  **koma** atau **spasi**: `id, +, id`.
- String kosong berarti menguji ε: mesin langsung dievaluasi pada ε-closure state awal.
- Simbol yang tidak ada di alfabet akan memunculkan pesan error yang menyebutkan
  karakter dan indeks posisinya.

---

## Validasi & Peringatan

**Error (membangun diagram digagalkan):**

- Himpunan state atau alfabet kosong / ada duplikat.
- State awal tidak diisi atau tidak ada pada himpunan state.
- State akhir tidak ada pada himpunan state.
- State asal / state tujuan transisi tidak terdaftar.
- Simbol pada transisi tidak terdaftar pada alfabet.
- Alfabet memuat simbol ε.
- Baris transisi tidak memiliki tanda `->`, atau simbol/state tujuan kosong.

**Peringatan (tetap diproses):**

- Ada state yang tidak dapat dicapai dari state awal.
- Tidak ada state akhir yang didefinisikan (semua string akan `REJECTED`).
- Mesin deterministik tetapi transisinya belum lengkap untuk semua pasangan
  state × simbol (DFA parsial).
- Mesin non-deterministik karena satu state + simbol memiliki lebih dari satu tujuan.

---

## Deploy

Struktur proyek ini adalah *static site*, sehingga dapat di-deploy ke layanan hosting
statis apa pun tanpa konfigurasi build.

### 0. Siapkan repositori Git (opsional tapi disarankan)

```bash
cd projek_uas
git init
git add .
git commit -m "FSM Simulator: simulasi visual DFA & NFA"
git branch -M main
git remote add origin https://github.com/<username>/<nama-repo>.git
git push -u origin main
```

### 1. GitHub Pages

1. Push proyek ke repositori GitHub seperti langkah di atas (pastikan `index.html`
   berada di **root** repositori).
2. Buka repositori → **Settings** → **Pages**.
3. Pada bagian **Build and deployment**:
   - **Source**: `Deploy from a branch`
   - **Branch**: `main` dan folder `/ (root)`
4. Klik **Save**, lalu tunggu 1–2 menit.
5. Aplikasi dapat diakses di `https://<username>.github.io/<nama-repo>/`.

> Jika ada berkas/folder berawalan garis bawah (`_`), tambahkan berkas kosong bernama
> `.nojekyll` di root agar Jekyll tidak memprosesnya. Proyek ini tidak memerlukannya.

### 2. Vercel

**Cara A — lewat dasbor web**

1. Masuk ke <https://vercel.com> lalu klik **Add New… → Project**.
2. Pilih repositori GitHub proyek ini → **Import**.
3. Karena tidak ada framework dan tidak ada build step, atur:
   - **Framework Preset**: `Other`
   - **Build Command**: *(kosongkan)*
   - **Output Directory**: *(kosongkan / `.`)*
   - **Install Command**: *(kosongkan)*
4. Klik **Deploy**. Situs tersedia di `https://<nama-proyek>.vercel.app`.

**Cara B — lewat CLI**

```bash
npm i -g vercel
vercel            # deploy sebagai preview
vercel --prod     # deploy ke produksi
```

### 3. Netlify

**Cara A — drag and drop (paling cepat)**

1. Buka <https://app.netlify.com/drop>.
2. Seret folder `projek_uas` (yang memuat `index.html`) ke area unggah.
3. Netlify langsung menerbitkan situs dan memberi URL acak yang bisa diganti
   di **Site settings → Change site name**.

**Cara B — dari repositori Git**

1. <https://app.netlify.com> → **Add new site → Import an existing project**.
2. Pilih GitHub → pilih repositori proyek.
3. Isi pengaturan:
   - **Build command**: *(kosongkan)*
   - **Publish directory**: `.` (atau `projek_uas` jika `index.html` berada di dalam subfolder)
4. Klik **Deploy site**.

**Cara C — lewat CLI**

```bash
npm i -g netlify-cli
netlify deploy --dir . --prod
```

---

## Catatan Teknis

- **Tanpa backend, tanpa database, tanpa API.** Semua perhitungan (parsing, tata letak,
  ε-closure, langkah simulasi) berjalan di browser.
- **Tanpa dependency pihak ketiga.** Tidak ada CDN, tidak ada npm, tidak ada proses build —
  hanya berkas statis murni.
- **Rendering diagram** memakai SVG asli (bukan Canvas), sehingga diagram tetap tajam pada
  layar beresolusi tinggi dan tiap elemennya dapat diberi gaya serta sorotan melalui CSS.
- **Tata letak otomatis** memakai algoritma *force-directed* (Fruchterman–Reingold) dengan
  beberapa kali percobaan (*restart*) dan pemilihan hasil terbaik berdasarkan jumlah
  persilangan tepi, panjang tepi, dan tumpang tindih antar node. Hasilnya deterministik
  untuk definisi mesin yang sama.
- **Alur satu langkah simulasi** untuk NFA: `state_aktif_baru = ε-closure( δ(state_aktif, simbol) )`.
  Untuk DFA, himpunan state aktif selalu berisi tepat satu state sehingga rumus yang sama
  tetap berlaku.
- **Status penerimaan** ditentukan setelah seluruh string dibaca: string **diterima** jika
  himpunan state aktif beririsan dengan himpunan state akhir.
- Seluruh penamaan berkas, komentar, dan antarmuka memakai Bahasa Indonesia agar mudah
  ditelusuri; kode ditata modular per tanggung jawab (model, layout, graph, simulator, UI).
- Kompatibel dengan browser modern yang mendukung Pointer Events, SVG `paint-order`,
  dan CSS Grid.

---

## Lisensi

Bebas dipakai untuk keperluan pembelajaran dan tugas akademik.
