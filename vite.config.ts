import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  // Serverio režimas: sąsaja ir API tame pačiame adrese, todėl nereikia CORS ir silpnesnio CSP.
  server: { proxy: { '/api': 'http://127.0.0.1:8787' } },
});
