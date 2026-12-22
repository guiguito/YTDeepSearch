import type { NextConfig } from 'next';

// The app is a folder of static files served by Tauri. There is no server.
const config: NextConfig = { output: 'export', images: { unoptimized: true }, devIndicators: false };
export default config;
