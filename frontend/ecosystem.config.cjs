/** PM2 process for the Next.js site. API calls go to https://api.upclift.com */
module.exports = {
  apps: [
    {
      name: "upclift-web",
      cwd: __dirname,
      script: "node_modules/next/dist/bin/next",
      args: "start -H 127.0.0.1 -p 3000",
      instances: 1,
      autorestart: true,
      env: {
        NODE_ENV: "production",
        PORT: "3000",
      },
    },
  ],
};
