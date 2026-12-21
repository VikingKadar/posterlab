declare module "heic-convert" {
  interface ConvertOptions {
    buffer: Buffer | Uint8Array;
    format: "JPEG" | "PNG";
    quality?: number;
  }
  function convert(options: ConvertOptions): Promise<Buffer>;
  namespace convert {
    function all(options: Omit<ConvertOptions, "quality"> & { quality?: number }): Promise<{ convert(): Promise<Buffer> }[]>;
  }
  export = convert;
}
