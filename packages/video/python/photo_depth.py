"""
PHOTO DEPTH (part 4): a free AI model (Depth Anything V2 Small, Apache-2.0) guesses how far away each part of a photo is.

  clips    the camera moves through the photo: near things move more than far things, so a photo feels filmed
  cutouts  the near subject without its background, so a thumbnail number can stand BEHIND it

Reads one JSON job from stdin and prints one JSON answer. Runs on the CPU, needs no internet and no AI request.
One photo that fails is reported and never stops the others (photo-depth.ts then shows it as before).
"""
import json
import os
import subprocess
import sys

import cv2
import numpy as np
import onnxruntime as ort

MODEL_SIZE = 518  # the model's fixed input size
MEAN = np.array([0.485, 0.456, 0.406], np.float32)
STD = np.array([0.229, 0.224, 0.225], np.float32)
STRETCH_LOW = 1.03  # always a little bigger than the screen, so no edge shows

# Zoom at the start and end, sideways shift at the start and end (share of the width). Stronger moves bend faces.
MOVES = {
    "push": (0.0, 0.13, 0.0, 0.0),
    "pull": (0.13, 0.0, 0.0, 0.0),
    "panLeft": (0.05, 0.08, 0.035, -0.035),
    "panRight": (0.05, 0.08, -0.035, 0.035),
    "rise": (0.02, 0.12, 0.012, -0.012),
    "dolly": (0.02, 0.1, -0.03, 0.03),
    "still": (0.0, 0.05, 0.0, 0.0),
}


def read(path):
    image = cv2.imread(path, cv2.IMREAD_COLOR)  # also turns the photo the right way up (EXIF)
    if image is None:
        raise ValueError("cannot read the photo")
    return image


def depth_of(model, image):
    """0 = far, 1 = near, in the size of the photo's own shape (518 high)."""
    small = cv2.cvtColor(cv2.resize(image, (MODEL_SIZE, MODEL_SIZE), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB)
    data = ((small.astype(np.float32) / 255 - MEAN) / STD).transpose(2, 0, 1)[None]
    out = model.run(None, {model.get_inputs()[0].name: data})[0].squeeze().astype(np.float32)
    low, high = np.percentile(out, [1, 99])
    if high - low < 1e-6:
        raise ValueError("the photo is flat")
    out = np.clip((out - low) / (high - low), 0, 1)
    height, width = image.shape[:2]
    return cv2.resize(out, (max(1, round(MODEL_SIZE * width / height)), MODEL_SIZE))


def cover(image, width, height, x=50.0, y=50.0):
    """Like CSS object-fit: cover with object-position x% y%."""
    h, w = image.shape[:2]
    k = max(width / w, height / h)
    big = cv2.resize(image, (max(width, round(w * k)), max(height, round(h * k))), interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)
    top = round((big.shape[0] - height) * y / 100)
    left = round((big.shape[1] - width) * x / 100)
    return big[top : top + height, left : left + width]


def aim_x(subject, photo_aspect, frame_aspect):
    """The same rule as aimX in thumbstyle.ts, so the cutout lies exactly on the photo."""
    if subject is None or photo_aspect <= frame_aspect:
        return 50
    visible = frame_aspect / photo_aspect
    left = min(100, max(0, subject)) / 100 - visible / 2
    return int(min(1, max(0, left / (1 - visible))) * 100 + 0.5)


def make_clip(model, job):
    width, height, fps = job["width"], job["height"], job["fps"]
    photo = read(job["photo"])
    # A wide photo in a tall video is cut around its subject when we know where that stands.
    x = aim_x(job.get("subjectX"), photo.shape[1] / photo.shape[0], width / height)
    # Half size is enough for the depth: it is smooth.
    depth = cover(depth_of(model, photo), width // 2, height // 2, x)
    image = cover(photo, width, height, x)
    # Near areas grow a little, so the edge of the subject moves WITH it and only the background is stretched.
    depth = cv2.GaussianBlur(cv2.dilate(depth, np.ones((7, 7), np.uint8)), (0, 0), 2.2)
    h, w = depth.shape
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
    px, py = xs - w / 2, ys - h / 2
    z0, z1, t0, t1 = MOVES.get(job["move"], MOVES["push"])
    frames = max(2, round(job["ms"] / 1000 * fps))
    command = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{width}x{height}", "-r", str(fps), "-i", "-"]
    command += ["-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-pix_fmt", "yuv420p", job["out"]]
    encoder = subprocess.Popen(command, stdin=subprocess.PIPE)
    try:
        for i in range(frames):
            p = i / (frames - 1)  # an even speed: the shot ends before the clip does
            zoom, shift = z0 + (z1 - z0) * p, (t0 + (t1 - t0) * p) * w
            # Which point of the photo comes to this place on screen? It depends on its own depth, so look a few times.
            qx, qy = px, py
            for _ in range(5):
                d = cv2.remap(depth, (qx + w / 2).astype(np.float32), (qy + h / 2).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
                scale = STRETCH_LOW + zoom * (0.15 + d)
                # Halfway to the new answer: thin grass jumped between two answers and looked torn.
                qx = (qx + (px - shift * (d - 0.35)) / scale) / 2 if _ else (px - shift * (d - 0.35)) / scale
                qy = (qy + py / scale) / 2 if _ else py / scale
            mx = cv2.resize(((qx + w / 2) * 2 + 0.5).astype(np.float32), (width, height))
            my = cv2.resize(((qy + h / 2) * 2 + 0.5).astype(np.float32), (width, height))
            encoder.stdin.write(cv2.remap(image, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT).tobytes())
    finally:
        encoder.stdin.close()
        code = encoder.wait()
    if code != 0:
        raise RuntimeError("ffmpeg could not write the clip")
    return {}


def refine(mask, image, radius=12, eps=1e-3):
    """Guided filter: the soft edge of the mask follows the real edge in the photo (hair, feathers)."""
    guide = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
    box = lambda a: cv2.blur(a, (2 * radius + 1, 2 * radius + 1))
    mean_g, mean_m = box(guide), box(mask)
    a = (box(guide * mask) - mean_g * mean_m) / (box(guide * guide) - mean_g * mean_g + eps)
    b = mean_m - a * mean_g
    return np.clip((box(a) * guide + box(b) - 0.15) / 0.7, 0, 1)


def make_cutout(model, job):
    """
    Finds a place where the subject covers a little of the text from below (enough to see depth, not enough to
    make it hard to read) and writes the subject as a PNG. {"top": null} = no good place in this photo.
    """
    width, height = job["width"], job["height"]
    photo = read(job["photo"])
    x = aim_x(job["subjectX"], photo.shape[1] / photo.shape[0], width / height)
    depth = cover(depth_of(model, photo), width, height, x, job["y"])
    image = cover(photo, width, height, x, job["y"])
    box_w, box_h = round(job["textWidth"]), round(job["textHeight"])
    left = (width - box_w) // 2
    best = None
    for top in range(round(job["minTop"]), round(job["maxTop"] - box_h), max(8, height // 120)):
        zone = depth[top : top + box_h, left : left + box_w]
        level, _ = cv2.threshold((zone * 255).astype(np.uint8), 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
        near = zone > level / 255
        if not near.any() or near.all() or zone[near].mean() - zone[~near].mean() < 0.18:
            continue
        half = box_h // 2
        cells = np.array_split(near, max(1, job["letters"]), axis=1)
        covered = near.mean()
        # The upper half must stay free, and no letter may lose more than 44% of its box (36% in a long number): a number that is read wrong is a false fact.
        if not 0.06 <= covered <= 0.22 or near[:half].mean() > 0.1 or max(c.mean() for c in cells) > (0.44 if job["letters"] <= 4 else 0.36):
            continue
        score = abs(covered - 0.15)
        if best is None or score < best[0]:
            best = (score, top, level / 255, covered)
    if best is None:
        return {"top": None}
    _, top, level, covered = best
    mask = refine((depth > level).astype(np.float32), image)
    if not cv2.imwrite(job["out"], np.dstack([image, (mask * 255).astype(np.uint8)])):
        raise RuntimeError("could not write the cutout")
    return {"top": int(top), "covered": round(float(covered), 2)}


def main():
    job = json.load(sys.stdin)
    options = ort.SessionOptions()
    options.log_severity_level = 3
    model = ort.InferenceSession(os.environ["DEPTH_MODEL"], options, providers=["CPUExecutionProvider"])
    done = []
    for item in job["items"]:
        try:
            result = make_cutout(model, item) if item["kind"] == "cutout" else make_clip(model, item)
            done.append({"ok": True, **result})
        except Exception as err:  # one bad photo must not lose the others
            done.append({"ok": False, "error": str(err)[:200]})
    print(json.dumps(done))


if __name__ == "__main__":
    main()
