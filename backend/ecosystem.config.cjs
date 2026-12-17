// PM2: jalankan dari folder backend ->  pm2 start ecosystem.config.cjs
module.exports = {
  apps: [
    {
      name: 'supervisi-hk-backend',
      script: 'src/server.js',
      cwd: __dirname,              // UPLOAD_DIR=uploads relatif ke folder backend
      exec_mode: 'fork',           // 1 proses: sinkron petugas KPI & cache cukup di satu tempat
      instances: 1,
      autorestart: true,
      max_memory_restart: '400M',
      env: {
        NODE_ENV: 'production',
        PORT: 5003,
      },
      time: true,                  // cap waktu di log
      out_file: 'logs/out.log',
      error_file: 'logs/error.log',
      merge_logs: true,
    },
  ],
};
