// Migrasi fitur "Input Kebersihan CS". Aman dijalankan berulang (idempoten).
//   npm run migrate:cs
import { query, getPool } from '../config/db.js';

const langkah = [
  ['petugas.kpi_id', `IF COL_LENGTH('petugas', 'kpi_id') IS NULL ALTER TABLE petugas ADD kpi_id INT NULL`],
  ['index petugas.kpi_id', `
    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_petugas_kpi_id')
      CREATE UNIQUE INDEX UX_petugas_kpi_id ON petugas(kpi_id) WHERE kpi_id IS NOT NULL`],

  ['tabel kebersihan_cs', `
    IF OBJECT_ID('kebersihan_cs', 'U') IS NULL
    CREATE TABLE kebersihan_cs (
      id                BIGINT IDENTITY(1,1) PRIMARY KEY,
      menu              VARCHAR(20)   NOT NULL
                        CONSTRAINT CK_kebersihan_cs_menu
                        CHECK (menu IN ('RUANGAN','KAMAR_MANDI','SELASAR','PENUNJANG','SAMPAH')),
      kode_bangsal      NVARCHAR(30)  NULL,
      nama_bangsal      NVARCHAR(100) NULL,
      kode_ruang        NVARCHAR(30)  NULL,
      nama_ruang        NVARCHAR(100) NULL,
      area_id           INT           NULL REFERENCES area(id),
      jenis_pembersihan VARCHAR(20)   NULL
                        CONSTRAINT CK_kebersihan_cs_jenis
                        CHECK (jenis_pembersihan IN ('RUANGAN','RUANGAN_KM','KAMAR_MANDI','SELASAR')),
      petugas_id        INT           NOT NULL REFERENCES petugas(id),
      status            VARCHAR(10)   NOT NULL CONSTRAINT DF_kebersihan_cs_status DEFAULT 'PROSES'
                        CONSTRAINT CK_kebersihan_cs_status CHECK (status IN ('PROSES','SELESAI')),
      catatan           NVARCHAR(500) NULL,
      waktu_mulai       DATETIME2(0)  NOT NULL CONSTRAINT DF_kebersihan_cs_mulai DEFAULT SYSDATETIME(),
      waktu_selesai     DATETIME2(0)  NULL,
      tanggal           DATE          NOT NULL CONSTRAINT DF_kebersihan_cs_tanggal DEFAULT CAST(SYSDATETIME() AS DATE),
      ip_address        VARCHAR(45)   NULL,
      is_deleted        BIT           NOT NULL CONSTRAINT DF_kebersihan_cs_deleted DEFAULT 0,
      created_at        DATETIME2(0)  NOT NULL CONSTRAINT DF_kebersihan_cs_created DEFAULT SYSDATETIME(),
      updated_at        DATETIME2(0)  NULL
    )`],
  ['index kebersihan_cs', `
    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_kebersihan_cs_tanggal')
      CREATE INDEX IX_kebersihan_cs_tanggal ON kebersihan_cs(tanggal, menu) INCLUDE (status, petugas_id, is_deleted);
    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_kebersihan_cs_status')
      CREATE INDEX IX_kebersihan_cs_status ON kebersihan_cs(status, is_deleted) INCLUDE (waktu_mulai)`],

  ['tabel kebersihan_cs_foto', `
    IF OBJECT_ID('kebersihan_cs_foto', 'U') IS NULL
    CREATE TABLE kebersihan_cs_foto (
      id             BIGINT IDENTITY(1,1) PRIMARY KEY,
      kebersihan_id  BIGINT        NOT NULL REFERENCES kebersihan_cs(id),
      tahap          VARCHAR(10)   NOT NULL
                     CONSTRAINT CK_kebersihan_cs_foto_tahap CHECK (tahap IN ('SEBELUM','SESUDAH')),
      file_path      NVARCHAR(255) NOT NULL,
      ukuran_kb      INT           NULL,
      created_at     DATETIME2(0)  NOT NULL CONSTRAINT DF_kebersihan_cs_foto_created DEFAULT SYSDATETIME()
    )`],
  ['index kebersihan_cs_foto', `
    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_kebersihan_cs_foto_kebersihan')
      CREATE INDEX IX_kebersihan_cs_foto_kebersihan ON kebersihan_cs_foto(kebersihan_id)`],

  /* ---------- menu Project Pembersihan ---------- */
  ['menu PROJECT', `
    IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_kebersihan_cs_menu'
               AND definition NOT LIKE '%PROJECT%')
      ALTER TABLE kebersihan_cs DROP CONSTRAINT CK_kebersihan_cs_menu;
    IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_kebersihan_cs_menu')
      ALTER TABLE kebersihan_cs ADD CONSTRAINT CK_kebersihan_cs_menu
        CHECK (menu IN ('RUANGAN','KAMAR_MANDI','SELASAR','PENUNJANG','SAMPAH','PROJECT'))`],
  ['kolom project', `
    IF COL_LENGTH('kebersihan_cs', 'nama_project') IS NULL ALTER TABLE kebersihan_cs ADD nama_project NVARCHAR(150) NULL;
    IF COL_LENGTH('kebersihan_cs', 'lokasi_teks')  IS NULL ALTER TABLE kebersihan_cs ADD lokasi_teks  NVARCHAR(150) NULL;
    IF COL_LENGTH('kebersihan_cs', 'checker_id')   IS NULL
      ALTER TABLE kebersihan_cs ADD checker_id INT NULL CONSTRAINT FK_kebersihan_cs_checker REFERENCES users(id)`],
  ['tabel kebersihan_cs_petugas', `
    IF OBJECT_ID('kebersihan_cs_petugas', 'U') IS NULL
    CREATE TABLE kebersihan_cs_petugas (
      kebersihan_id  BIGINT NOT NULL REFERENCES kebersihan_cs(id),
      petugas_id     INT    NOT NULL REFERENCES petugas(id),
      urutan         TINYINT NOT NULL CONSTRAINT DF_kebersihan_cs_petugas_urutan DEFAULT 1,
      CONSTRAINT PK_kebersihan_cs_petugas PRIMARY KEY (kebersihan_id, petugas_id)
    )`],
  ['index kebersihan_cs_petugas', `
    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_kebersihan_cs_petugas_petugas')
      CREATE INDEX IX_kebersihan_cs_petugas_petugas ON kebersihan_cs_petugas(petugas_id)`],
  // Cross-check: supervisi yang dibuat dari pekerjaan CS
  ['kolom kebersihan_cs.supervisi_id', `
    IF COL_LENGTH('kebersihan_cs', 'supervisi_id') IS NULL
      ALTER TABLE kebersihan_cs ADD supervisi_id BIGINT NULL
        CONSTRAINT FK_kebersihan_cs_supervisi REFERENCES supervisi(id)`],
  // Laporan perbaikan temuan oleh petugas CS
  ['kolom laporan CS di tindak_lanjut', `
    IF COL_LENGTH('tindak_lanjut', 'lapor_petugas_id') IS NULL
      ALTER TABLE tindak_lanjut ADD lapor_petugas_id INT NULL
        CONSTRAINT FK_tindak_lanjut_lapor_petugas REFERENCES petugas(id);
    IF COL_LENGTH('tindak_lanjut', 'lapor_catatan') IS NULL ALTER TABLE tindak_lanjut ADD lapor_catatan NVARCHAR(500) NULL;
    IF COL_LENGTH('tindak_lanjut', 'lapor_pada')    IS NULL ALTER TABLE tindak_lanjut ADD lapor_pada DATETIME2 NULL`],
  ['index tindak_lanjut area', `
    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_tl_area')
      CREATE INDEX IX_tl_area ON tindak_lanjut(area_id, status)`],
];

try {
  for (const [nama, text] of langkah) {
    await query(text);
    console.log(`  ✔ ${nama}`);
  }
  console.log('Migrasi kebersihan CS selesai.');
} catch (e) {
  console.error('✖ Migrasi gagal:', e.message);
  process.exitCode = 1;
} finally {
  await (await getPool()).close();
}
