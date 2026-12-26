import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { easyClip } from "./steps/mypictures";

const has = (tool: string) => { try { execFileSync(tool, ["-version"], { stdio: "ignore" }); return true; } catch { return false; } };
const skip = has("ffmpeg") && has("ffprobe") ? false : "ffmpeg is not installed";
const dir = mkdtempSync(path.join(tmpdir(), "easy-clip-"));

test("my pictures: a tall 4K 60 fps .mov becomes a light silent .mp4 of the same shape", { skip }, async () => {
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=size=2160x3840:rate=60:duration=1", "-f", "lavfi", "-i", "sine=duration=1", "-c:v", "libx264", "-preset", "ultrafast", "-c:a", "aac", path.join(dir, "a.mov")]);
  assert.equal(await easyClip(dir, "a.mov"), "a-light.mp4");
  const info = execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_name,width,height,r_frame_rate", "-of", "csv=p=0", path.join(dir, "a-light.mp4")]).toString().trim();
  assert.equal(info, "h264,1080,1920,30/1"); // one stream only: no sound
});

test("my pictures: a file ffmpeg cannot read is used as it is", { skip }, async () => {
  writeFileSync(path.join(dir, "b.mp4"), "not a video");
  assert.equal(await easyClip(dir, "b.mp4"), "b.mp4");
});
