import { uid } from "./db";

/** Images live in KV (R2 is not enabled on this account). Values up to 25 MB. */
export async function storeImage(cache: KVNamespace, bytes: ArrayBuffer, contentType: string) {
  const key = `img:${uid()}`;
  await cache.put(key, bytes, { metadata: { contentType } });
  return `/api/images/${key}`;
}

export async function storeRemoteImage(cache: KVNamespace, url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not download generated image (${res.status})`);
  return storeImage(cache, await res.arrayBuffer(), res.headers.get("content-type") ?? "image/png");
}

export function dataUrlToBytes(dataUrl: string) {
  const [meta, b64] = dataUrl.split(",");
  const contentType = meta.match(/data:([^;]+)/)?.[1] ?? "image/png";
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { bytes: bytes.buffer, contentType };
}
