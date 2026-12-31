const serverOriginValue = process.env.SERVER_URL;
if (!serverOriginValue) {
  throw new Error('Set SERVER_URL in Vercel to your Dokploy API HTTPS origin.');
}

const serverOrigin = new URL(serverOriginValue);
if (serverOrigin.protocol !== 'https:' || serverOrigin.pathname !== '/' || serverOrigin.search || serverOrigin.hash) {
  throw new Error('SERVER_URL must be an HTTPS origin without a path.');
}

export const config = {
  buildCommand: 'npm run build',
  outputDirectory: 'dist',
  rewrites: [
    { source: '/api', destination: `${serverOrigin.origin}/api` },
    { source: '/api/:path*', destination: `${serverOrigin.origin}/api/:path*` },
  ],
};
