import { buildApp } from './app.js';
import { env } from './config.js';

async function start() {
  const app = await buildApp();
  await app.listen({ port: env.port, host: '0.0.0.0' });
  console.log(`${env.appBrandName} API corriendo en http://localhost:${env.port}`);
  console.log(`Swagger OpenAPI disponible en http://localhost:${env.port}/docs`);
}

start().catch((err) => {
  console.error('Error fatal al iniciar API:', err);
  process.exit(1);
});
