// Load JOSE natively from the CommonJS Nest build.
export function loadJose(): Promise<typeof import('jose')> {
  const nativeImport = new Function('return import("jose")') as () => Promise<typeof import('jose')>;
  return nativeImport();
}
