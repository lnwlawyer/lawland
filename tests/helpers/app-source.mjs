import { readFileSync } from 'node:fs';

const ROOT_URL = new URL('../../', import.meta.url);

export function readIndexHtml() {
  return readFileSync(new URL('index.html', ROOT_URL), 'utf8');
}

export function readAppStyles() {
  return readFileSync(new URL('styles/main.css', ROOT_URL), 'utf8');
}

export function readAppScript() {
  return readFileSync(new URL('src/app.mjs', ROOT_URL), 'utf8');
}

export function readAppSource() {
  const html = readIndexHtml();
  const css = readAppStyles().replace(/\n$/, '');
  const js = readAppScript().replace(/\n$/, '');
  return html
    .replace(
      '<link rel="stylesheet" href="./styles/main.css">',
      `<style>\n${css}\n    </style>`
    )
    .replace(
      '<script type="module" src="./src/app.mjs"></script>',
      `<script type="module">\n${js}\n    </script>`
    );
}
