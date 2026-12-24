#!/usr/bin/env python3
"""Pi Lab 1.8.0: finite, local camera experiments; no motor or network control.

Run --help without camera dependencies. Each analysed frame emits one JSON line.
CSI needs Picamera2; USB uses OpenCV VideoCapture. --save writes the first raw
frame once, and --show optionally opens a local desktop preview.
"""

import argparse
from contextlib import suppress
from datetime import datetime, timezone
import json
from pathlib import Path
import sys
import time


def parse_args():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", choices=("csi", "usb"), default="csi")
    parser.add_argument("--camera-index", type=int, default=0)
    parser.add_argument("--mode", choices=("color", "motion", "line"), default="color")
    parser.add_argument("--color", choices=("red", "green", "blue", "yellow"), default="red")
    parser.add_argument("--frames", type=int, default=120, help="Number of frames; always finite (default: 120)")
    parser.add_argument("--fps", type=float, default=10, help="Maximum analysis rate; not a camera performance guarantee")
    parser.add_argument("--width", type=int, default=640)
    parser.add_argument("--height", type=int, default=480)
    parser.add_argument("--hue-tolerance", type=float, default=22, help="Hue radius in degrees, 1..90")
    parser.add_argument("--min-area", type=float, default=0.3, help="Minimum connected-region area as percent of image or ROI")
    parser.add_argument("--motion-threshold", type=int, default=25, help="Grayscale difference, 1..255")
    parser.add_argument("--line-threshold", type=int, default=90, help="Pixels darker than this grayscale value, 1..254")
    parser.add_argument("--roi-top", type=float, default=0.6, help="Line ROI starts at this fraction of image height, 0..0.9")
    parser.add_argument("--save", type=Path, help="Save first raw frame as a new .jpg/.jpeg/.png file; never overwrite")
    parser.add_argument("--show", action="store_true", help="Open local desktop preview; press q or Esc to stop")
    args = parser.parse_args()
    checks = (
        (args.camera_index >= 0, "--camera-index must be non-negative"),
        (1 <= args.frames <= 100000, "--frames must be 1..100000"),
        (0 < args.fps <= 60, "--fps must be greater than 0 and at most 60"),
        (64 <= args.width <= 1920 and 64 <= args.height <= 1080, "image dimensions must be 64..1920 by 64..1080"),
        (1 <= args.hue_tolerance <= 90, "--hue-tolerance must be 1..90 degrees"),
        (0 < args.min_area < 100, "--min-area must be greater than 0 and below 100 percent"),
        (1 <= args.motion_threshold <= 255, "--motion-threshold must be 1..255"),
        (1 <= args.line_threshold <= 254, "--line-threshold must be 1..254"),
        (0 <= args.roi_top <= 0.9, "--roi-top must be 0..0.9"),
    )
    for valid, message in checks:
        if not valid:
            parser.error(message)
    if args.save:
        if args.save.suffix.lower() not in (".jpg", ".jpeg", ".png"):
            parser.error("--save requires .jpg, .jpeg or .png")
        if args.save.exists() or not args.save.parent.is_dir():
            parser.error("--save needs a new filename in an existing directory")
    return args


def regions(mask, min_area, cv2, np):
    count, labels, stats, centers = cv2.connectedComponentsWithStats(mask, connectivity=8)
    minimum = max(1, int(mask.size * min_area / 100))
    candidates = [i for i in range(1, count) if int(stats[i, cv2.CC_STAT_AREA]) >= minimum]
    candidates.sort(key=lambda i: int(stats[i, cv2.CC_STAT_AREA]), reverse=True)
    if not candidates:
        return None, 0
    selected = candidates[0]
    x, y, width, height, area = (int(value) for value in stats[selected])
    return {
        "bbox_xywh": [x, y, width, height],
        "centroid_px": [round(float(value), 2) for value in centers[selected]],
        "target_pixel_fraction": round(area / mask.size, 5),
    }, len(candidates)


def analyse(frame, previous_gray, args, cv2, np):
    height, width = frame.shape[:2]
    result = {"found": False, "status": "not_found", "suggestion": "stop"}
    gray = cv2.GaussianBlur(cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY), (5, 5), 0)
    roi_y = 0
    if args.mode == "motion":
        if previous_gray is None or previous_gray.shape != gray.shape:
            return {**result, "status": "baseline", "changed_pixel_fraction": None, "suggestion": "wait_for_next_frame"}, gray
        difference = cv2.absdiff(gray, previous_gray)
        mask = (difference >= args.motion_threshold).astype(np.uint8) * 255
        changed = float(np.count_nonzero(mask)) / mask.size
        result["changed_pixel_fraction"] = round(changed, 5)
        region, count = regions(mask, args.min_area, cv2, np)
        if region:
            result.update(region)
            result.update(found=True, status="widespread_change" if changed > 0.7 else "change", suggestion="observe_frame_change")
        else:
            result.update(status="still", suggestion="observe")
        result["region_count"] = count
        return result, gray

    if args.mode == "color":
        hsv = cv2.cvtColor(frame, cv2.COLOR_BGR2HSV)
        target_h = {"red": 0, "green": 120, "blue": 240, "yellow": 60}[args.color] / 2
        difference = np.abs(hsv[:, :, 0].astype(np.float32) - target_h)
        hue_distance = np.minimum(difference, 180 - difference)
        mask = ((hue_distance <= args.hue_tolerance / 2) & (hsv[:, :, 1] >= 80) & (hsv[:, :, 2] >= 50)).astype(np.uint8) * 255
        mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((3, 3), dtype=np.uint8))
        result["color"] = args.color
    else:
        roi_y = min(height - 1, int(height * args.roi_top))
        roi = gray[roi_y:, :]
        mask = (roi < args.line_threshold).astype(np.uint8) * 255
        result["roi_xywh"] = [0, roi_y, width, height - roi_y]
        result["dark_pixel_fraction"] = round(float(np.count_nonzero(mask)) / mask.size, 5)

    region, count = regions(mask, args.min_area, cv2, np)
    result["region_count"] = count
    if args.mode == "line" and (result["dark_pixel_fraction"] > 0.6 or count > 1):
        result["status"] = "ambiguous_line"
        return result, gray
    if region:
        region["bbox_xywh"][1] += roi_y
        region["centroid_px"][1] += roi_y
        offset = (region["centroid_px"][0] - (width - 1) / 2) / max(1, (width - 1) / 2)
        result.update(region)
        result.update(found=True, status="detected", offset_x=round(offset, 4))
        result["suggestion"] = "left" if offset < -0.12 else "right" if offset > 0.12 else "center"
    return result, gray


def save_frame(path, frame, cv2):
    success, encoded = cv2.imencode(path.suffix.lower(), frame)
    if not success:
        raise RuntimeError("Could not encode the requested image")
    with path.open("xb") as output:
        output.write(encoded.tobytes())


def show_frame(frame, result, args, cv2):
    display = frame.copy()
    if "roi_xywh" in result:
        x, y, width, height = result["roi_xywh"]
        cv2.rectangle(display, (x, y), (x + width - 1, y + height - 1), (120, 180, 255), 1)
    if "bbox_xywh" in result:
        x, y, width, height = result["bbox_xywh"]
        cv2.rectangle(display, (x, y), (x + width - 1, y + height - 1), (0, 220, 110), 2)
        cx, cy = (int(value) for value in result["centroid_px"])
        cv2.circle(display, (cx, cy), 4, (0, 220, 110), -1)
    cv2.putText(display, f"{args.mode}: {result['status']}", (12, 26), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 220, 110), 2)
    cv2.imshow("Pi Lab - local vision reference", display)
    return cv2.waitKey(1) & 0xFF not in (27, ord("q"))


def main():
    args = parse_args()
    try:
        import cv2
        import numpy as np
    except ImportError:
        print("Missing OpenCV/NumPy. On Raspberry Pi OS: sudo apt install python3-opencv python3-numpy", file=sys.stderr)
        return 1
    camera = None
    capture = None
    previous_gray = None
    try:
        if args.source == "csi":
            try:
                from picamera2 import Picamera2
            except ImportError as exc:
                raise RuntimeError("CSI input needs Picamera2: sudo apt install python3-picamera2") from exc
            camera = Picamera2(args.camera_index)
            # Picamera2 RGB888 buffers contain B,G,R, matching OpenCV's default.
            camera.configure(camera.create_preview_configuration(main={"size": (args.width, args.height), "format": "RGB888"}))
            camera.start()
        else:
            capture = cv2.VideoCapture(args.camera_index)
            if not capture.isOpened():
                raise RuntimeError(f"Cannot open USB camera index {args.camera_index}")
            capture.set(cv2.CAP_PROP_FRAME_WIDTH, args.width)
            capture.set(cv2.CAP_PROP_FRAME_HEIGHT, args.height)
            capture.set(cv2.CAP_PROP_FPS, args.fps)
        time.sleep(0.5)
        for index in range(args.frames):
            started = time.perf_counter()
            if camera is not None:
                frame = camera.capture_array("main")
            else:
                success, frame = capture.read()
                if not success:
                    raise RuntimeError("USB camera stopped returning frames")
            if frame is None or frame.ndim != 3 or frame.shape[2] != 3 or not frame.size:
                raise RuntimeError("Camera did not return a valid three-channel BGR frame")
            # USB drivers may ignore requested dimensions; analyse a bounded image.
            scale = min(1, args.width / frame.shape[1], args.height / frame.shape[0])
            if scale < 1:
                frame = cv2.resize(frame, (max(1, int(frame.shape[1] * scale)), max(1, int(frame.shape[0] * scale))), interpolation=cv2.INTER_AREA)
            measured = time.perf_counter()
            result, previous_gray = analyse(frame, previous_gray, args, cv2, np)
            result.update(
                frame_index=index + 1,
                captured_at=datetime.now(timezone.utc).isoformat(),
                source=args.source,
                mode=args.mode,
                image_size=[int(frame.shape[1]), int(frame.shape[0])],
                analysis_ms=round((time.perf_counter() - measured) * 1000, 2),
                simulation_advice_only=True,
            )
            if index == 0 and args.save:
                save_frame(args.save, frame, cv2)
                result["saved_frame"] = str(args.save)
            print(json.dumps(result, ensure_ascii=False, allow_nan=False), flush=True)
            if args.show and not show_frame(frame, result, args, cv2):
                break
            time.sleep(max(0, 1 / args.fps - (time.perf_counter() - started)))
        return 0
    except KeyboardInterrupt:
        print("Stopped by user; camera resources released.", file=sys.stderr)
        return 130
    except Exception as exc:
        print(f"Vision experiment failed: {exc}", file=sys.stderr)
        return 1
    finally:
        if camera is not None:
            with suppress(Exception):
                camera.stop()
            with suppress(Exception):
                camera.close()
        if capture is not None:
            capture.release()
        if args.show:
            with suppress(Exception):
                cv2.destroyAllWindows()


if __name__ == "__main__":
    sys.exit(main())
