import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { config } from './app/app.config';

// The shared build emits an ES module that resolves icons relative to its URL.
async function start() {
  const components = new URL('vendor/webawesome.js', document.baseURI);
  await import(/* @vite-ignore */ components.href);
  await bootstrapApplication(App, config);
}
start().catch((error) => {
  console.error(error);
  const root = document.querySelector('pecule-root');
  if (root)
    root.textContent = 'Le chargement de Pécule a échoué. Vérifiez la connexion puis rechargez la page.';
});
