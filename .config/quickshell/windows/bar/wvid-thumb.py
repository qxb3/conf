#!/usr/bin/env python3
"""Thumbnail a .wvid file from its first frame (see welp's docs/wvid.md).

Frame 0 is self-contained given a zero-initialised NV12 canvas, so a
thumbnail needs only the header, the first index entry and frame 0's
payload. The NV12 frame is downscaled while converting to RGB, so even a
4K loop costs a fraction of a second and no image library is needed.

Usage:
  wvid-thumb.py CACHE_DIR SRC.wvid [SRC.wvid ...]
      Generate <stem>-<hash>.png in CACHE_DIR for each source that is
      missing or older than its source, print "SRC\\tTHUMB" per success.
  wvid-thumb.py --one SRC.wvid DST.png
      Generate a single thumbnail.
"""

import os
import struct
import subprocess
import sys
import zlib
from hashlib import md5
from pathlib import Path

THUMB_WIDTH = 480

try:  # Python 3.14+
    from compression import zstd

    def zstd_decompress(data):
        return zstd.decompress(data)

except ImportError:  # optional third-party module
    try:
        import io

        import zstandard

        def zstd_decompress(data):
            return zstandard.ZstdDecompressor().stream_reader(io.BytesIO(data)).read()

    except ImportError:  # last resort: the zstd CLI

        def zstd_decompress(data):
            return subprocess.run(
                ["zstd", "-d", "-q", "-c"], input=data, stdout=subprocess.PIPE, check=True
            ).stdout


def first_frame(path):
    """Reconstruct frame 0 of a .wvid as NV12. Returns (w, h, flags, bytes)."""
    with open(path, "rb") as f:
        header = f.read(64)
        if len(header) < 64 or header[:8] != b"WELPNV12":
            raise ValueError("not a .wvid file")
        version, width, height = struct.unpack_from("<III", header, 8)
        tile, count = struct.unpack_from("<II", header, 28)
        flags = header[36]
        index_offset = struct.unpack_from("<Q", header, 40)[0] or 64
        if version != 2:
            raise ValueError(f"unsupported .wvid version {version}")
        if not (width and height and tile and count):
            raise ValueError("corrupt .wvid header")

        f.seek(index_offset)
        entry = f.read(12)
        if len(entry) < 12:
            raise ValueError("truncated .wvid index")
        offset, length = struct.unpack_from("<QI", entry, 0)

        f.seek(offset)
        payload = f.read(length)
        if len(payload) < length:
            raise ValueError("truncated .wvid frame 0")

    tiles_x = (width + tile - 1) // tile
    tiles_y = (height + tile - 1) // tile
    bitmap_len = (tiles_x * tiles_y + 7) // 8
    if len(payload) < bitmap_len:
        raise ValueError("truncated .wvid tile bitmap")
    bitmap = payload[:bitmap_len]

    frame = bytearray(width * height * 3 // 2)
    uv_base = width * height
    pos = bitmap_len
    for t in range(tiles_x * tiles_y):
        if not (bitmap[t // 8] >> (t % 8)) & 1:
            continue
        if pos + 4 > len(payload):
            raise ValueError("truncated .wvid tile")
        clen = struct.unpack_from("<I", payload, pos)[0]
        pos += 4
        raw = zstd_decompress(payload[pos : pos + clen])
        pos += clen

        tx, ty = (t % tiles_x) * tile, (t // tiles_x) * tile
        tw = min(tile, width - tx)
        th = min(tile, height - ty)
        if len(raw) != tw * th * 3 // 2:
            raise ValueError("corrupt .wvid tile size")

        for r in range(th):
            dst = (ty + r) * width + tx
            frame[dst : dst + tw] = raw[r * tw : (r + 1) * tw]
        for r in range(th // 2):
            dst = uv_base + (ty // 2 + r) * width + tx
            src = tw * th + r * tw
            frame[dst : dst + tw] = raw[src : src + tw]

    return width, height, flags, frame


def png_chunk(kind, data):
    return (
        struct.pack(">I", len(data))
        + kind
        + data
        + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
    )


def to_png(frame, width, height, flags, out_w=THUMB_WIDTH):
    """Downscale NV12 to an RGB PNG byte string, honouring the header flags."""
    out_w = min(out_w, width)
    out_h = max(1, round(height * out_w / width))
    full = bool(flags & 2)
    bt709 = bool(flags & 1)
    yo = 0.0 if full else 16 / 255
    ys = 1.0 if full else 255 / 219
    cs = 1.0 if full else 255 / 224
    if bt709:
        kr, kg_u, kg_v, kb = 1.5748, 0.187324, 0.468124, 1.8556
    else:
        kr, kg_u, kg_v, kb = 1.596, 0.392, 0.813, 2.018

    # 2x2 supersampling while shrinking at least 2x keeps small features
    # from aliasing away; near 1:1 a single centre sample is enough.
    steps = (0.5,) if width < 2 * out_w and height < 2 * out_h else (0.25, 0.75)
    uv_base = width * height
    inv255 = 1 / 255

    rows = []
    for oy in range(out_h):
        row = bytearray(b"\x00")
        for ox in range(out_w):
            r_acc = g_acc = b_acc = 0.0
            for fy in steps:
                sy = min(height - 1, int((oy + fy) * height / out_h))
                y_row = sy * width
                uv_row = uv_base + (sy // 2) * width
                for fx in steps:
                    sx = min(width - 1, int((ox + fx) * width / out_w))
                    yy = (frame[y_row + sx] * inv255 - yo) * ys
                    uv = uv_row + (sx // 2) * 2
                    u = (frame[uv] * inv255 - 0.5) * cs
                    v = (frame[uv + 1] * inv255 - 0.5) * cs
                    r_acc += yy + kr * v
                    g_acc += yy - kg_u * u - kg_v * v
                    b_acc += yy + kb * u
            n = len(steps) * len(steps)
            for c in (r_acc / n, g_acc / n, b_acc / n):
                row.append(0 if c <= 0 else 255 if c >= 1 else round(c * 255))
        rows.append(bytes(row))

    return (
        b"\x89PNG\r\n\x1a\n"
        + png_chunk(b"IHDR", struct.pack(">IIBBBBB", out_w, out_h, 8, 2, 0, 0, 0))
        + png_chunk(b"IDAT", zlib.compress(b"".join(rows), 6))
        + png_chunk(b"IEND", b"")
    )


def thumbnail(src, dst):
    dst = Path(dst)
    if dst.is_file() and dst.stat().st_size > 0 and dst.stat().st_mtime >= Path(src).stat().st_mtime:
        return dst
    width, height, flags, frame = first_frame(src)
    tmp = dst.with_name(dst.name + f".tmp{os.getpid()}")
    dst.parent.mkdir(parents=True, exist_ok=True)
    try:
        tmp.write_bytes(to_png(frame, width, height, flags))
        tmp.replace(dst)
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise
    return dst


def thumb_name(src, cache_dir):
    stem = "".join(c if c.isalnum() or c in "._-" else "_" for c in Path(src).stem) or "wvid"
    digest = md5(str(Path(src).resolve()).encode()).hexdigest()[:12]
    return Path(cache_dir) / f"{stem}-{digest}.png"


def main(argv):
    if argv[:1] == ["--one"]:
        if len(argv) != 3:
            print(__doc__, file=sys.stderr)
            return 2
        thumbnail(argv[1], argv[2])
        return 0

    if len(argv) < 2:
        print(__doc__, file=sys.stderr)
        return 2
    cache_dir, sources = argv[0], argv[1:]
    ok = True
    for src in sources:
        dst = thumb_name(src, cache_dir)
        try:
            thumbnail(src, dst)
        except Exception as e:
            print(f"wvid-thumb: {src}: {e}", file=sys.stderr)
            ok = False
            continue
        print(f"{src}\t{dst}", flush=True)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
