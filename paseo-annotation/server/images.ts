/// <reference types="node" />
import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { MAX_IMAGE_BYTES } from "../shared/annotations";

export async function saveImage(data: string, home = process.env.PASEO_HOME || join(homedir(), ".paseo")) {
  const bytes = Buffer.from(data, "base64");
  const signature = bytes.subarray(0, 12).toString("hex");
  const ext = signature.startsWith("89504e470d0a1a0a") ? "png"
    : signature.startsWith("ffd8ff") ? "jpg"
    : /^52494646.{8}57454250$/.test(signature) ? "webp" : null;
  if (!ext || bytes.length > MAX_IMAGE_BYTES || bytes.toString("base64") !== data) {
    throw new Error("Invalid or oversized clipboard image");
  }
  const dir = join(home, "paseo-attachments");
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const path = join(dir, randomUUID() + "." + ext);
  await writeFile(path, bytes, { flag: "wx", mode: 0o600 });
  return { path };
}
