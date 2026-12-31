declare module 'lz-string' {
  export function compressToEncodedURIComponent(input: string): string;
  export function decompressFromEncodedURIComponent(compressed: string): string;
  const LZString: {
    compressToEncodedURIComponent(input: string): string;
    decompressFromEncodedURIComponent(compressed: string): string;
  };
  export default LZString;
}
