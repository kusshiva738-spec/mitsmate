import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mitsmate.app',
  appName: 'MITS-Mate',
  webDir: 'www',
  server: {
    url: 'https://mitsmate.vercel.app',
    cleartext: false
  }
};

export default config;