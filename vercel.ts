const backendOriginValue = process.env.BACKEND_ORIGIN;
if (!backendOriginValue) {
  throw new Error('Set BACKEND_ORIGIN in Vercel to your Dokploy API HTTPS origin.');
}

const backendOrigin = new URL(backendOriginValue);
if (backendOrigin.protocol !== 'https:' || backendOrigin.pathname !== '/' || backendOrigin.search || backendOrigin.hash) {
  throw new Error('BACKEND_ORIGIN must be an HTTPS origin without a path.');
}

export const config = {
  buildCommand: 'npm run build --workspace @saptech/frontend',
  outputDirectory: 'frontend/dist',
  rewrites: [
    { source: '/api', destination: `${backendOrigin.origin}/api` },
    { source: '/api/:path*', destination: `${backendOrigin.origin}/api/:path*` },
  ],
};
