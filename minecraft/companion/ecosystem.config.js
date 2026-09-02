module.exports = {
  apps: [
    {
      name: "tomodaki-companion",
      script: "./index.js",
      cwd: __dirname,
      autorestart: true,
      max_restarts: 10,
      restart_delay: 3000,
    },
  ],
};