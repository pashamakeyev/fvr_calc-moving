const paths = {
  box: '<path d="m5 10 11-6 11 6v14l-11 6-11-6V10Zm0 0 11 6 11-6M16 16v14M10 7l11 6v6"/>',
  sofa: '<path d="M7 16V9q0-3 3-3h12q3 0 3 3v7M7 24v4m18-4v4M3 16q0-3 3-3t3 3v4h14v-4q0-3 3-3t3 3v8H3v-8Z"/>',
  armchair: '<path d="M8 16V8q0-3 3-3h10q3 0 3 3v8M6 24v4m20-4v4M4 16q0-3 3-3t3 3v4h12v-4q0-3 3-3t3 3v8H4v-8Z"/>',
  bed: '<path d="M4 24v4m24-4v4M4 17V7h24v10M4 17h24v7H4v-7Zm4 0v-6h7v6m2 0v-6h7v6"/>',
  wardrobe: '<path d="M6 5h20v23H6V5Zm10 0v23M12 15v4m8-4v4M8 28v2m16-2v2"/>',
  table: '<path d="M3 12h26v6H3v-6Zm4 6v10m18-10v10M5 8h22"/>',
  chair: '<path d="M9 17V5h14v12M7 17h18v6H7v-6Zm2 6v6m14-6v6M9 11h14"/>',
  desk: '<path d="M3 12h26v5H3v-5Zm3 5v12m20-12v12M18 17v8h8M20 21h4"/>',
  fridge: '<path d="M8 4h16v25H8V4Zm0 10h16M11 8v3m0 7v5M10 29v1m12-1v1"/>',
  washer: '<path d="M5 5h22v24H5V5Zm0 7h22M9 9h1m3 0h1"/><circle cx="16" cy="20" r="6"/><path d="M11 21q4-5 10-1"/>',
  piano: '<path d="M5 7h22v18H5V7Zm0 11h22M8 25v4m16-4v4M5 22h22M9 18v4m5-4v4m4-4v4m5-4v4M9 7v7h14V7"/>',
  packing: '<path d="m5 12 11 5 11-5-11-5-11 5Zm0 0v13l11 5 11-5V12M16 17v13M10 9l11 6m-5-8V2m-5 2 5 3 5-3"/>',
  tools: '<path d="m5 27 15-15M21 5a7 7 0 0 0-9 9L3 25l4 4 11-11a7 7 0 0 0 9-9l-5 5-5-5 4-4Z"/>',
  heavy: '<path d="M10 10a6 6 0 0 1 12 0M8 10h16l4 18H4l4-18Z"/><path d="M12 19h8m-4-4v8"/>',
};
export const icon = (name, className = '') => `<svg class="item-icon ${className}" viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">${paths[name] ?? paths.box}</svg>`;
export const routeArt = () => `<svg class="route-art" viewBox="0 0 600 125" aria-hidden="true" fill="none"><path d="M0 22h600M0 102h600M68 0v125M192 0v125M424 0v125M542 0v125" stroke="#E6E4E0" stroke-width="12"/><rect x="226" y="18" width="72" height="31" rx="7" fill="#E6E4E0"/><rect x="350" y="81" width="44" height="30" rx="7" fill="#E6E4E0"/><path d="M106 63h194q12 0 12 12v15q0 12 12 12h166V63" stroke="#21201F" stroke-width="3" stroke-dasharray="6 6"/><circle cx="106" cy="63" r="18" fill="#21201F"/><circle cx="490" cy="63" r="18" fill="#FCE000"/><text x="106" y="69" text-anchor="middle" fill="white" font-family="Arial" font-size="16">A</text><text x="490" y="69" text-anchor="middle" fill="#21201F" font-family="Arial" font-size="16">B</text></svg>`;
