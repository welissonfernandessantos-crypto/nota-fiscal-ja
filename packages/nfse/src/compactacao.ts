import { gunzipSync, gzipSync } from "node:zlib";

export const gzipBase64 = (xml: string): string => gzipSync(Buffer.from(xml, "utf8")).toString("base64");
export const gunzipBase64 = (b64: string): string => gunzipSync(Buffer.from(b64, "base64")).toString("utf8");
