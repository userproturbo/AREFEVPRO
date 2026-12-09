import "server-only";
import { readFile } from "node:fs/promises";

export type BuildInfo = { version: string; id: string; environment: string; builtAt: string | null; branch?: string };

export async function getBuildInfo(): Promise<BuildInfo | null> {
  if (process.env.NODE_ENV !== "production") {
    const { version } = JSON.parse(await readFile("package.json", "utf8"));
    return { version, id: "development", environment: "development", builtAt: null };
  }
  try {
    const [json, id] = await Promise.all([
      readFile(".next/arefevpro-build-info.json", "utf8"), readFile(".next/BUILD_ID", "utf8"),
    ]);
    const info = JSON.parse(json) as BuildInfo;
    return info.id === id.trim() ? info : null;
  } catch { return null; }
}
