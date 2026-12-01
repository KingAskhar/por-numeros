import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'io.github.kingaskhar.pornumeros',
  appName: 'Por números',
  // Capacitor empaqueta la compilación de Vite tal cual.
  webDir: 'dist',
  android: {
    // Fondo mientras carga la WebView, igual al tema claro de la app.
    backgroundColor: '#EDF0F5',
  },
};

export default config;
