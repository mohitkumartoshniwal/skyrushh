import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const output = new URL("../public/icons/", import.meta.url);
await mkdir(output, { recursive: true });

// The rails, car and supports fit inside the central 80% diameter safe area.
// Keep the background full bleed so the launcher can apply its own mask.
function artwork(scale) {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    <defs>
      <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#244969"/><stop offset="1" stop-color="#0d233c"/></linearGradient>
      <linearGradient id="orange" x2="0" y2="1"><stop stop-color="#ffc16d"/><stop offset="1" stop-color="#ff5a28"/></linearGradient>
    </defs>
    <rect width="512" height="512" fill="url(#sky)"/>
    <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
      <circle cx="335" cy="169" r="31" fill="#ffd491"/>
      <path d="M96 324 176 249 247 307 309 256 405 332Z" fill="#315878"/>
      <path d="M120 341H393" stroke="#5b819e" stroke-width="9" stroke-linecap="round"/>
      <path d="M144 279v58m42-124v124m47-122v122m49-68v68m54-36v36m44-54v54" stroke="#82a7bc" stroke-width="7" stroke-linecap="round"/>
      <path d="M104 305c55 0 55-113 111-113 49 0 52 106 108 106 30 0 59-22 85-54" fill="none" stroke="#0c2842" stroke-width="28" stroke-linecap="round"/>
      <path d="M104 302c55 0 55-113 111-113 49 0 52 106 108 106 30 0 59-22 85-54" fill="none" stroke="url(#orange)" stroke-width="18" stroke-linecap="round"/>
      <path d="M105 297c54 0 55-113 110-113 52 0 55 105 108 105 29 0 58-20 84-52" fill="none" stroke="#ffdb99" stroke-width="4" stroke-linecap="round"/>
      <g transform="translate(247 194) rotate(46)">
        <path d="M-36-29h23l10 11h25l17 10-5 16h-64L-41-5Z" fill="#f6fbff" stroke="#152f4a" stroke-width="5" stroke-linejoin="round"/>
        <path d="M-33-8h60l10 6-4 9h-61Z" fill="#ef562e"/>
        <circle cx="-19" cy="9" r="6" fill="#132b47"/><circle cx="19" cy="9" r="6" fill="#132b47"/>
      </g>
    </g>
  </svg>`);
}

const icons = [
  ["skyrushh-icon-192.png", 192, 1.14],
  ["skyrushh-icon-512.png", 512, 1.14],
  ["skyrushh-icon-maskable-512.png", 512, 1],
  ["skyrushh-apple-touch-icon.png", 180, 1.14],
  ["skyrushh-favicon-32.png", 32, 1.22],
];

await Promise.all(
  icons.map(([name, size, scale]) =>
    sharp(artwork(scale))
      .resize(size, size)
      .flatten()
      .png()
      .toFile(fileURLToPath(new URL(name, output))),
  ),
);
console.log(`Generated ${icons.length} SkyRushh icons in public/icons.`);
