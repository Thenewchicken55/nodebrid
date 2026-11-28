// Adapted version of https://github.com/Stremio/stremio-addon-sdk/blob/v1.6.2/src/landingTemplate.js
import type { VylaStatus } from './source/Vyla';
import { Config, CustomManifest } from './types';
import { envGet } from './utils';

const STYLESHEET = `
:root {
  --bg: #0b0e14;
  --card: rgba(255, 255, 255, 0.045);
  --card-border: rgba(255, 255, 255, 0.09);
  --text: #eef1f8;
  --muted: #98a1b3;
  --accent: #8b5cf6;
  --accent-2: #22d3ee;
  --danger: #f87171;
  --radius: 18px;
}

* {
  box-sizing: border-box;
}

html,
body {
  margin: 0;
  padding: 0;
  min-height: 100%;
}

body {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 4vh 2vw;
  font-family: 'Inter', 'Segoe UI', Arial, sans-serif;
  font-size: 15px;
  line-height: 1.55;
  color: var(--text);
  background-color: var(--bg);
  background-image:
    radial-gradient(60rem 40rem at 15% -10%, rgba(139, 92, 246, 0.22), transparent 60%),
    radial-gradient(50rem 36rem at 95% 110%, rgba(34, 211, 238, 0.14), transparent 60%),
    var(--page-bg, none);
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
}

body::before {
  content: '';
  position: fixed;
  inset: 0;
  background: rgba(5, 7, 12, 0.72);
  z-index: -1;
}

#addon {
  width: min(680px, 100%);
  padding: 3rem 3rem 2.25rem;
  background: var(--card);
  border: 1px solid var(--card-border);
  border-radius: var(--radius);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  box-shadow: 0 2rem 6rem rgba(0, 0, 0, 0.45);
}

.brand {
  display: flex;
  align-items: center;
  gap: 1.1rem;
}

.logo {
  position: relative;
  width: 64px;
  height: 64px;
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 18px;
  background: linear-gradient(140deg, rgba(139, 92, 246, 0.9), rgba(34, 211, 238, 0.75));
  box-shadow: 0 0.75rem 2rem rgba(139, 92, 246, 0.35);
  overflow: hidden;
}

.logo img {
  width: 60%;
  filter: brightness(0) invert(1);
}

/* the signature: a tiny equalizer that "streams" inside the logo */
.logo::after {
  content: '';
  position: absolute;
  left: 50%;
  bottom: 7px;
  width: 22px;
  height: 10px;
  transform: translateX(-50%);
  background:
    linear-gradient(var(--bg), var(--bg)) left bottom / 3px 4px no-repeat,
    linear-gradient(var(--bg), var(--bg)) center bottom / 3px 8px no-repeat,
    linear-gradient(var(--bg), var(--bg)) right bottom / 3px 6px no-repeat;
  background-repeat: no-repeat;
  animation: eq 1.1s ease-in-out infinite alternate;
}

@keyframes eq {
  from { background-size: 3px 3px, 3px 9px, 3px 5px; }
  to   { background-size: 3px 8px, 3px 4px, 3px 9px; }
}

@media (prefers-reduced-motion: reduce) {
  .logo::after { animation: none; }
}

.brand-text h1 {
  margin: 0;
  font-family: 'Space Grotesk', 'Inter', sans-serif;
  font-size: 1.7rem;
  font-weight: 700;
  letter-spacing: -0.01em;
}

.version {
  display: inline-block;
  margin-top: 0.15rem;
  padding: 0.1rem 0.55rem;
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--accent-2);
  background: rgba(34, 211, 238, 0.1);
  border: 1px solid rgba(34, 211, 238, 0.25);
  border-radius: 999px;
  vertical-align: middle;
}

.description {
  margin-top: 1.1rem;
  color: var(--muted);
  font-size: 0.95rem;
}

.description small {
  font-size: inherit;
}

.section {
  margin-top: 1.75rem;
  padding-top: 1.5rem;
  border-top: 1px solid var(--card-border);
}

.section h2,
.section h3 {
  margin: 0 0 0.75rem;
  font-family: 'Space Grotesk', 'Inter', sans-serif;
  font-size: 0.8rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.12em;
  color: var(--muted);
}

.section p {
  margin: 0 0 0.75rem;
  color: var(--muted);
  font-size: 0.9rem;
}

.section p strong {
  color: var(--text);
}

.section ul {
  margin: 0;
  padding-left: 1.2rem;
  color: var(--muted);
  font-size: 0.9rem;
}

.section li {
  margin-bottom: 0.3rem;
}

.badges {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 0.25rem;
}

.badge {
  padding: 0.3rem 0.75rem;
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--text);
  background: rgba(139, 92, 246, 0.14);
  border: 1px solid rgba(139, 92, 246, 0.3);
  border-radius: 999px;
}

.badge.catalog {
  background: rgba(34, 211, 238, 0.1);
  border-color: rgba(34, 211, 238, 0.25);
}

.vyla-status {
  margin: 0;
  padding: 0.85rem 1rem;
  font-size: 0.85rem;
  color: var(--muted);
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid var(--card-border);
  border-radius: 12px;
}

.vyla-status strong {
  color: var(--text);
}

.vyla-status.ok strong {
  color: #34d399;
}

.vyla-status.off strong {
  color: var(--danger);
}

/* configuration form */
.form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.9rem 1.25rem;
}

.form-element {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.form-element.wide {
  grid-column: 1 / -1;
}

.form-element.checkbox {
  flex-direction: row;
  align-items: center;
  gap: 0.6rem;
  padding: 0.55rem 0.75rem;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid var(--card-border);
  border-radius: 12px;
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease;
}

.form-element.checkbox:hover {
  border-color: rgba(139, 92, 246, 0.45);
  background: rgba(139, 92, 246, 0.08);
}

.form-element.checkbox input {
  accent-color: var(--accent);
  width: 1rem;
  height: 1rem;
  margin: 0;
}

.form-element .label-to-top {
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--text);
}

.form-element input[type='text'],
.form-element input[type='number'],
.form-element input[type='password'],
.form-element select {
  width: 100%;
  padding: 0.6rem 0.8rem;
  font: inherit;
  font-size: 0.88rem;
  color: var(--text);
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid var(--card-border);
  border-radius: 10px;
  outline: none;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.form-element input:focus,
.form-element select:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px rgba(139, 92, 246, 0.25);
}

.form-element input::placeholder {
  color: var(--muted);
}

/* install area */
.install-card {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

#installLink {
  display: block;
  text-decoration: none;
}

#installLink button,
.copy-btn {
  border: 0;
  font: inherit;
  cursor: pointer;
}

#installLink button {
  width: 100%;
  padding: 0.95rem 1.5rem;
  font-family: 'Space Grotesk', 'Inter', sans-serif;
  font-size: 1rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: #fff;
  background: linear-gradient(120deg, var(--accent), var(--accent-2));
  border-radius: 14px;
  box-shadow: 0 0.75rem 2rem rgba(139, 92, 246, 0.4);
  transition: transform 0.12s ease, box-shadow 0.12s ease, filter 0.12s ease;
}

#installLink button:hover {
  transform: translateY(-1px);
  filter: brightness(1.08);
  box-shadow: 0 1rem 2.5rem rgba(34, 211, 238, 0.35);
}

#installLink button:active {
  transform: translateY(0);
}

#installLink button:focus-visible,
.copy-btn:focus-visible,
a:focus-visible {
  outline: 2px solid var(--accent-2);
  outline-offset: 2px;
}

.install-steps {
  margin: 0;
  padding-left: 1.2rem;
  color: var(--muted);
  font-size: 0.85rem;
}

.install-steps li {
  margin-bottom: 0.35rem;
}

.install-steps strong {
  color: var(--text);
}

.addon-url {
  display: flex;
  gap: 0.6rem;
}

.addon-url input {
  flex: 1;
  min-width: 0;
  padding: 0.6rem 0.8rem;
  font-family: ui-monospace, 'SF Mono', Menlo, monospace;
  font-size: 0.78rem;
  color: var(--text);
  background: rgba(0, 0, 0, 0.3);
  border: 1px solid var(--card-border);
  border-radius: 10px;
  outline: none;
}

.addon-url input:focus {
  border-color: var(--accent);
}

.copy-btn {
  padding: 0 1.1rem;
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--text);
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid var(--card-border);
  border-radius: 10px;
  transition: background 0.15s ease;
}

.copy-btn:hover {
  background: rgba(139, 92, 246, 0.25);
}

.contact {
  margin-top: 1.75rem;
  padding-top: 1.25rem;
  border-top: 1px solid var(--card-border);
  text-align: center;
  color: var(--muted);
  font-size: 0.82rem;
}

.contact a {
  color: var(--accent-2);
  text-decoration: none;
}

.contact a:hover {
  text-decoration: underline;
}

@media (max-width: 560px) {
  #addon {
    padding: 2rem 1.4rem;
  }

  .form-grid {
    grid-template-columns: 1fr;
  }
}
`;

const trimTrailingSlashes = (value: string) => value.replace(/\/+$/, '');

/**
 * Stremio's stremio:// deep links open the desktop client, which then installs the manifest URL
 * carried inside them. Works for both HTTPS deployments and plain-HTTP local installs: the client
 * keeps the scheme implied by the host (127.0.0.1 is allowed over HTTP).
 */
export function buildInstallUrl(installBase: string, config?: Config): string {
  const base = trimTrailingSlashes(installBase);
  const manifestPath = config ? `/${encodeURIComponent(JSON.stringify(config))}/manifest.json` : '/manifest.json';

  if (/^https?:\/\//.test(base)) {
    return `stremio://${base.replace(/^https?:\/\//, '')}${manifestPath}`;
  }

  return `${base}${manifestPath}`;
}

export interface LandingTemplateOptions {
  vylaStatus?: VylaStatus;
  installBase?: string;
  config?: Config;
}

export function landingTemplate(manifest: CustomManifest, options: LandingTemplateOptions = {}) {
  const { vylaStatus, config } = options;
  const installBase = options.installBase ? trimTrailingSlashes(options.installBase) : undefined;
  // the script rebuilds this link on every form change; this is the pre-JavaScript fallback
  const initialInstallUrl = installBase ? buildInstallUrl(installBase, config) : undefined;
  const background = manifest.background || 'https://dl.strem.io/addon-background.jpg';
  const logo = manifest.logo || 'https://dl.strem.io/addon-logo.png';
  const contactHTML = manifest.contactEmail
    ? `<div class="contact">
      <p>Questions or issues? Contact the ${manifest.name} creator:</p>
      <a href="mailto:${manifest.contactEmail}">${manifest.contactEmail}</a>
    </div>`
    : '';

  const installHintHTML = `
      <ol class="install-steps">
        <li><strong>Click INSTALL</strong> — Stremio opens and adds the add-on automatically.</li>
        <li>Prefer to paste it yourself? In Stremio go to <strong>Addons &rarr; Add Addons</strong>,
          paste the add-on URL below and press <strong>Install</strong>.</li>
        <li><code>127.0.0.1</code> and <code>localhost</code> are allowed over plain HTTP;
          any other host needs HTTPS or a tunnel.</li>
      </ol>`;

  const vylaHTML = vylaStatus
    ? `<div class="vyla-status ${vylaStatus.available ? 'ok' : 'off'}">
        <strong>Vyla provider pack:</strong> ${vylaStatus.available
          ? `enabled — ${vylaStatus.providers.join(', ')}. Every provider has its own toggle below.`
          : `disabled — ${vylaStatus.reason}. Configured providers: ${vylaStatus.providers.join(', ') || 'none'}. Set VYLA_TMDB_API_KEY to a TMDB v3 API key and restart to enable it.`}
      </div>

      <div class="section"></div>`
    : '';

  const catalogsHTML = (manifest.catalogs ?? []).length
    ? `<div class="badges">
      ${(manifest.catalogs ?? []).map(catalog => `<span class="badge catalog">${catalog.name}</span>`).join('')}
      </div>`
    : '';

  const typeBadges = manifest.types
    .map(type => `<span class="badge">${type.charAt(0).toUpperCase() + type.slice(1)}${type !== 'series' ? 's' : ''}</span>`)
    .join('');

  let formHTML = '';
  let script = '';

  if ((manifest.config || []).length) {
    let options = '';
    manifest.config.forEach((elem) => {
      const key = elem.key;
      if (['text', 'number', 'password'].includes(elem.type)) {
        const isRequired = elem.required ? ' required' : '';
        const defaultHTML = elem.default ? ` value="${elem.default}"` : '';
        const inputType = elem.type;
        options += `
        <div class="form-element">
          <label class="label-to-top" for="${key}">${elem.title}</label>
          <input type="${inputType}" id="${key}" name="${key}"${defaultHTML}${isRequired}/>
        </div>
        `;
      } else if (elem.type === 'checkbox') {
        const isChecked = elem.default === 'checked' ? ' checked' : '';
        options += `
        <label class="form-element checkbox" for="${key}">
          <input type="checkbox" id="${key}" name="${key}"${isChecked}> <span>${elem.title}</span>
        </label>
        `;
      } else if (elem.type === 'select') {
        const defaultValue = elem.default || (elem.options || [])[0];
        options += `<div class="form-element">
        <label class="label-to-top" for="${key}">${elem.title}</label>
        <select id="${key}" name="${key}">
        `;
        const selections = elem.options || [];
        selections.forEach((el) => {
          const isSelected = el === defaultValue ? ' selected' : '';
          options += `<option value="${el}"${isSelected}>${el}</option>`;
        });
        options += `</select>
               </div>
               `;
      }
    });
    if (options.length) {
      formHTML = `
      <form class="form-grid" id="mainForm" aria-label="Add-on configuration">
        ${options}
      </form>
      `;
    }
  }

  script = `
      const installBase = ${installBase ? JSON.stringify(installBase) : 'window.location.origin'};
      const installLink = document.getElementById('installLink');
      const addonUrl = document.getElementById('addonUrl');
      const copyAddonUrl = document.getElementById('copyAddonUrl');
      const mainForm = document.getElementById('mainForm');

      const toManifestUrl = (formConfig) => installBase + '/' + (formConfig ? encodeURIComponent(JSON.stringify(formConfig)) + '/' : '') + 'manifest.json';
      // stremio:// deep links are handled by the Stremio desktop client; it installs the manifest
      // inside the link, for both HTTPS deployments and local HTTP add-ons
      const toInstallUrl = (manifestUrl) => manifestUrl.indexOf('http') === 0 ? 'stremio://' + manifestUrl.replace(/^https?:\\/\\//, '') : manifestUrl;

      const updateLink = () => {
        let formConfig = null;
        if (mainForm) {
          formConfig = Object.fromEntries(new FormData(mainForm));
          if (typeof formConfig.mediaFlowProxyUrl === 'string') {
            formConfig.mediaFlowProxyUrl = formConfig.mediaFlowProxyUrl.replace(/^https?:\\/\\//, '');
          }
        }
        const manifestUrl = toManifestUrl(formConfig);
        installLink.href = toInstallUrl(manifestUrl);
        addonUrl.value = manifestUrl;
      };

      installLink.addEventListener('click', (event) => {
        if (mainForm && !mainForm.reportValidity()) {
          event.preventDefault();
        }
      });

      if (mainForm) {
        mainForm.addEventListener('change', updateLink);
        mainForm.addEventListener('submit', (event) => event.preventDefault());
      }

      const copy = (value) => {
        if (navigator.clipboard && window.isSecureContext) {
          return navigator.clipboard.writeText(value).catch(() => {
            addonUrl.select();
            document.execCommand('copy');
          });
        }
        addonUrl.select();
        document.execCommand('copy');
        return Promise.resolve();
      };

      copyAddonUrl.onclick = () => {
        addonUrl.select();
        copy(addonUrl.value).then(() => {
          copyAddonUrl.textContent = 'Copied';
          setTimeout(() => { copyAddonUrl.textContent = 'Copy'; }, 1500);
        });
      };

      updateLink();
      `;

  return `
  <!DOCTYPE html>
  <html lang="en">

  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${manifest.name} - Stremio Add-on</title>
    <style>${STYLESHEET}</style>
    <link rel="shortcut icon" href="${logo}" type="image/x-icon">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet">
  </head>

  <body style="--page-bg: url(${background});">
    <main id="addon">
      <div class="brand">
        <div class="logo">
          <img src="${logo}" alt="">
        </div>
        <div class="brand-text">
          <h1>${manifest.name}</h1>
          <span class="version">v${manifest.version || '0.0.0'}</span>
        </div>
      </div>

      <p class="description"><small>${manifest.description.replace(/\n/g, '<br>') || ''}</small></p>

      <div class="section">
        <h2>What it streams</h2>
        <div class="badges">
          ${typeBadges}
        </div>
        ${catalogsHTML}
      </div>

      <div class="section">
        <h2>About</h2>
        <p>
          The source code is on <a href="https://github.com/Thenewchicken55/nodebrid" target="_blank" rel="noopener">GitHub</a>.
          NoDebrid only links to media that third-party streaming websites publish publicly — it hosts no media,
          uses no Debrid service and does not touch P2P. HTTP streams have limits: some hosters need a Referer
          header players may not send, and sites come and go. Self-host it for the best experience.
        </p>
        ${envGet('CONFIGURATION_DESCRIPTION') || ''}
      </div>

      ${vylaHTML}

      ${formHTML ? `<div class="section"><h2>Configure</h2>${formHTML}</div>` : ''}

      <div class="section install-card">
        <h2>Install</h2>
        <a id="installLink" href="${initialInstallUrl ?? '#'}">
          <button type="button" name="Install">Install in Stremio</button>
        </a>
        ${installHintHTML}
        <div class="addon-url">
          <input id="addonUrl" type="text" readonly value="" aria-label="Add-on URL" spellcheck="false">
          <button type="button" class="copy-btn" id="copyAddonUrl">Copy</button>
        </div>
      </div>

      ${contactHTML}
    </main>
    <script>
      ${script}
    </script>
  </body>

  </html>`;
}
