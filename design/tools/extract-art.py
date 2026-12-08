#!/usr/bin/env python3
"""Extract lossless WebP game art from aligned or slightly drifting generated sheets.

Requires Pillow. Transparent sheets are separated by connected alpha islands
rather than cut blindly at nominal grid lines. Beast frames share one canvas
and bottom anchor; environment props are individually trimmed.
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass, field
from pathlib import Path
import sys
from typing import Iterator

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont


@dataclass(frozen=True)
class Layout:
    columns: int
    rows: int
    names: tuple[str, ...]
    shared_canvas: bool = False
    floor: bool = False


LAYOUTS = {
    "beast": Layout(
        5, 3,
        tuple(
            f"{direction}-{pose}"
            for pose in ("idle", "walk-a", "walk-b")
            for direction in range(5)
        ),
        shared_canvas=True,
    ),
    "cover": Layout(4, 3, (
        "cover-counter-h", "cover-counter-v", "cover-planter-h", "cover-planter-v",
        "cover-booth-h", "cover-booth-v", "cover-boiler-h", "cover-boiler-v",
        "cover-crate", "cover-pillar", "wall-h", "wall-v",
    )),
    "props": Layout(3, 2, (
        "prop-pot", "prop-cask", "prop-weight",
        "prop-valve", "prop-gong", "decor-lantern",
    )),
    "floor": Layout(3, 2, (
        "floor-glasshouse", "floor-powder", "floor-ticket",
        "floor-boiler", "floor-ring", "floor-passage",
    ), floor=True),
}


@dataclass
class Run:
    y: int
    start: int
    end: int
    parent: int
    rank: int = 0


@dataclass
class Island:
    runs: list[Run] = field(default_factory=list)
    area: int = 0
    sum_x: int = 0
    sum_y: int = 0
    left: int = sys.maxsize
    top: int = sys.maxsize
    right: int = 0
    bottom: int = 0

    def add(self, run: Run) -> None:
        count = run.end - run.start
        self.runs.append(run)
        self.area += count
        self.sum_x += (run.start + run.end - 1) * count // 2
        self.sum_y += run.y * count
        self.left = min(self.left, run.start)
        self.right = max(self.right, run.end)
        self.top = min(self.top, run.y)
        self.bottom = max(self.bottom, run.y + 1)

    @property
    def center(self) -> tuple[float, float]:
        return self.sum_x / self.area, self.sum_y / self.area


def scan_runs(row: bytes) -> Iterator[tuple[int, int]]:
    """Yield nonzero spans of a binary thresholded alpha row (end exclusive)."""
    x = 0
    while x < len(row):
        start = row.find(b"\xff", x)
        if start < 0:
            return
        end = row.find(b"\x00", start)
        if end < 0:
            end = len(row)
        yield start, end
        x = end + 1


def alpha_islands(alpha: Image.Image, threshold: int, min_pixels: int) -> list[Island]:
    """Label 8-connected foreground islands using a scan-line union-find."""
    width, height = alpha.size
    binary = alpha.point([0 if value < threshold else 255 for value in range(256)]).tobytes()
    runs: list[Run] = []

    def find(index: int) -> int:
        while runs[index].parent != index:
            parent = runs[index].parent
            runs[index].parent = runs[parent].parent
            index = runs[index].parent
        return index

    def union(first: int, second: int) -> None:
        a, b = find(first), find(second)
        if a == b:
            return
        if runs[a].rank < runs[b].rank:
            a, b = b, a
        runs[b].parent = a
        if runs[a].rank == runs[b].rank:
            runs[a].rank += 1

    previous: list[int] = []
    for y in range(height):
        current = []
        prior_cursor = 0
        for left, right in scan_runs(binary[y * width : (y + 1) * width]):
            index = len(runs)
            runs.append(Run(y, left, right, index))
            current.append(index)
            # Inclusive comparison connects diagonally touching pixels too.
            while prior_cursor < len(previous) and runs[previous[prior_cursor]].end < left:
                prior_cursor += 1
            cursor = prior_cursor
            while cursor < len(previous) and runs[previous[cursor]].start <= right:
                union(index, previous[cursor])
                cursor += 1
        previous = current

    islands: dict[int, Island] = {}
    for index, run in enumerate(runs):
        islands.setdefault(find(index), Island()).add(run)
    return [island for island in islands.values() if island.area >= min_pixels]


def cell_bounds(size: tuple[int, int], layout: Layout, index: int) -> tuple[int, int, int, int]:
    width, height = size
    row, column = divmod(index, layout.columns)
    return (
        round(column * width / layout.columns),
        round(row * height / layout.rows),
        round((column + 1) * width / layout.columns),
        round((row + 1) * height / layout.rows),
    )


def read_foreground(source: Path, alpha_floor: int, alpha_ceiling: int) -> Image.Image:
    with Image.open(source) as image:
        rgba = image.convert("RGBA")
    if alpha_floor or alpha_ceiling != 255:
        remap = [round(255 * min(1, max(0, (value - alpha_floor) / (alpha_ceiling - alpha_floor))))
                 for value in range(256)]
        rgba.putalpha(rgba.getchannel("A").point(remap))
    minimum, maximum = rgba.getchannel("A").getextrema()
    if minimum == 255:
        raise ValueError(
            "The source is completely opaque. Transparent sprite sheets need actual alpha "
            "rather than a painted checkerboard or background."
        )
    if maximum == 0:
        raise ValueError("The source contains no visible pixels.")
    return rgba


def extract_alpha(
    image: Image.Image,
    layout: Layout,
    threshold: int,
    min_pixels: int,
    fringe: int,
    grid_crop: bool,
) -> list[Image.Image]:
    alpha = image.getchannel("A")
    cell_width = image.width / layout.columns
    cell_height = image.height / layout.rows
    groups: list[list[Island]] = [[] for _ in layout.names]
    islands = alpha_islands(alpha, threshold, min_pixels)
    for island in islands:
        center_x, center_y = island.center
        row = min(layout.rows - 1, int(center_y / cell_height))
        column = min(layout.columns - 1, int(center_x / cell_width))
        groups[row * layout.columns + column].append(island)

    sprites = []
    errors = []
    for index, (name, group) in enumerate(zip(layout.names, groups)):
        if grid_crop:
            sprite = image.crop(cell_bounds(image.size, layout, index))
            # Use the same alpha threshold for bounding boxes, but keep a soft fringe.
            box = sprite.getchannel("A").point(
                [0 if value < threshold else 255 for value in range(256)]
            ).getbbox()
            if box is None:
                errors.append(f"{name} has no meaningful alpha inside its nominal cell")
                continue
            left, top, right, bottom = box
            sprite = sprite.crop((
                max(0, left - fringe), max(0, top - fringe),
                min(sprite.width, right + fringe), min(sprite.height, bottom + fringe),
            ))
            sprites.append(sprite)
            continue

        if not group:
            errors.append(f"{name} has no foreground island; inspect its source cell")
            continue
        core_area = sum(island.area for island in group)
        # A few accidental stray pixels do not constitute usable art.
        if core_area < max(min_pixels, cell_width * cell_height * 0.008):
            errors.append(f"{name} foreground is unexpectedly small ({core_area} pixels)")
            continue

        left = min(island.left for island in group)
        top = min(island.top for island in group)
        right = max(island.right for island in group)
        bottom = max(island.bottom for island in group)
        if right - left > cell_width * 1.5 or bottom - top > cell_height * 1.5:
            errors.append(
                f"{name} spans more than 1.5 nominal cells: {right-left}×{bottom-top}. "
                "The sheet may contain touching objects or a visible background."
            )
            continue
        nominal = cell_bounds(image.size, layout, index)
        if left < nominal[0] or top < nominal[1] or right > nominal[2] or bottom > nominal[3]:
            print(f"Notice: {name} extends across a nominal boundary; recovered its full island.")

        # Keep original anti-aliased alpha and soft edge pixels near each assigned
        # island, but discard nearby components that belong to neighbouring cells.
        left, top = max(0, left - fringe), max(0, top - fringe)
        right, bottom = min(image.width, right + fringe), min(image.height, bottom + fringe)
        sprite = image.crop((left, top, right, bottom))
        mask = Image.new("L", sprite.size)
        draw = ImageDraw.Draw(mask)
        for island in group:
            for run in island.runs:
                draw.line((run.start - left, run.y - top, run.end - left - 1, run.y - top), fill=255)
        if fringe:
            mask = mask.filter(ImageFilter.MaxFilter(fringe * 2 + 1))
        sprite.putalpha(ImageChops.multiply(sprite.getchannel("A"), mask))
        sprites.append(sprite)

    if errors:
        raise ValueError("\n".join(errors))
    return sprites


def pad_sprites(sprites: list[Image.Image], margin: float, shared_canvas: bool) -> list[Image.Image]:
    sizes = [sprite.size for sprite in sprites]
    if shared_canvas:
        largest = max(width for width, _ in sizes), max(height for _, height in sizes)
        sizes = [largest] * len(sprites)
    output = []
    for sprite, (width, height) in zip(sprites, sizes):
        padding = max(2, round(max(width, height) * margin))
        canvas = Image.new("RGBA", (width + padding * 2, height + padding * 2))
        # Center horizontally, place the bottom of each body at a shared baseline.
        canvas.alpha_composite(sprite, ((canvas.width - sprite.width) // 2, canvas.height - padding - sprite.height))
        output.append(canvas)
    return output


def extract_floor(source: Path, layout: Layout, inset: int) -> list[Image.Image]:
    with Image.open(source) as image:
        rgb = image.convert("RGB")
    panels = []
    for index in range(len(layout.names)):
        left, top, right, bottom = cell_bounds(rgb.size, layout, index)
        panel = rgb.crop((left + inset, top + inset, right - inset, bottom - inset))
        side = min(panel.size)
        if side < 32:
            raise ValueError("Floor panel is too small after inset")
        x = (panel.width - side) // 2
        y = (panel.height - side) // 2
        panels.append(panel.crop((x, y, x + side, y + side)))
    return panels


def write_contact_sheet(path: Path, sprites: list[Image.Image], layout: Layout) -> None:
    cell_size = 180
    label_height = 22
    sheet = Image.new("RGB", (
        cell_size * layout.columns,
        (cell_size + label_height) * layout.rows,
    ), "#1a2032")
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.load_default()
    for index, (name, sprite) in enumerate(zip(layout.names, sprites)):
        row, column = divmod(index, layout.columns)
        x = column * cell_size
        y = row * (cell_size + label_height)
        for tile_y in range(y, y + cell_size, 12):
            for tile_x in range(x, x + cell_size, 12):
                tone = "#324052" if ((tile_x - x) // 12 + (tile_y - y) // 12) % 2 else "#455366"
                draw.rectangle((tile_x, tile_y, tile_x + 11, tile_y + 11), fill=tone)
        preview = sprite.copy()
        preview.thumbnail((cell_size - 16, cell_size - 14), Image.Resampling.LANCZOS)
        sheet.paste(
            preview,
            (x + (cell_size - preview.width) // 2, y + cell_size - preview.height - 7),
            preview.getchannel("A") if preview.mode == "RGBA" else None,
        )
        draw.text((x + 5, y + cell_size + 4), name, fill="#f7dfb1", font=font)
    path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(path)


def layout_for(args: argparse.Namespace) -> Layout:
    if args.mode == "grid":
        if not args.columns or not args.rows or not args.names:
            raise ValueError("Custom grids require --columns, --rows and --names.")
        names = tuple(name for token in args.names for name in token.split(",") if name)
        if args.columns < 1 or args.rows < 1:
            raise ValueError("Columns and rows must be positive.")
        if len(names) != args.columns * args.rows:
            raise ValueError(f"Expected {args.columns * args.rows} names; received {len(names)}.")
        if len(set(names)) != len(names) or any("/" in name or "\\" in name or name in (".", "..") for name in names):
            raise ValueError("Asset names must be distinct filename stems.")
        return Layout(args.columns, args.rows, names, shared_canvas=args.shared_canvas, floor=args.opaque_panels)
    return LAYOUTS[args.mode]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=(*LAYOUTS, "grid"))
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--columns", type=int, help="Custom grid column count")
    parser.add_argument("--rows", type=int, help="Custom grid row count")
    parser.add_argument("--names", nargs="+", help="Custom asset stems in row-major order, separated by commas or spaces")
    parser.add_argument("--opaque-panels", action="store_true", help="Crop custom grid as square RGB floor panels instead of alpha sprites")
    parser.add_argument("--shared-canvas", action="store_true", help="Give custom-grid sprites one shared bottom-aligned frame")
    parser.add_argument("--threshold", type=int, default=12, help="Minimum alpha for connected-island detection (default 12)")
    parser.add_argument("--alpha-floor", type=int, default=0, help="Treat source alpha at or below this value as transparent")
    parser.add_argument("--alpha-ceiling", type=int, default=255, help="Treat source alpha at or above this value as opaque")
    parser.add_argument("--min-pixels", type=int, default=6, help="Ignore smaller disconnected alpha islands")
    parser.add_argument("--fringe", type=int, default=4, help="Keep original alpha within this many pixels of each island")
    parser.add_argument("--margin", type=float, default=.04, help="Transparent padding around extracted art, relative to largest dimension")
    parser.add_argument("--grid-crop", action="store_true", help="Explicitly crop by cell instead of recovering drifting islands")
    parser.add_argument("--floor-inset", type=int, default=0, help="Crop this many source pixels from the edges of each floor panel")
    parser.add_argument("--contact", type=Path, help="Write a labelled contact-sheet PNG for visual QA")
    parser.add_argument("--dry-run", action="store_true", help="Validate and report dimensions without writing files")
    args = parser.parse_args()

    try:
        if not (1 <= args.threshold <= 255 and args.min_pixels >= 1 and args.fringe >= 0 and args.margin >= 0 and args.floor_inset >= 0 and 0 <= args.alpha_floor < args.alpha_ceiling <= 255):
            raise ValueError("Threshold, pixel count, fringe, margin and inset are out of bounds.")
        layout = layout_for(args)
        if layout.floor:
            sprites = extract_floor(args.source, layout, args.floor_inset)
        else:
            image = read_foreground(args.source, args.alpha_floor, args.alpha_ceiling)
            sprites = extract_alpha(image, layout, args.threshold, args.min_pixels, args.fringe, args.grid_crop)
            sprites = pad_sprites(sprites, args.margin, layout.shared_canvas)
        for name, sprite in zip(layout.names, sprites):
            print(f"{name}.webp  {sprite.width}×{sprite.height}  {sprite.mode}")
        if not args.dry_run:
            args.output.mkdir(parents=True, exist_ok=True)
            for name, sprite in zip(layout.names, sprites):
                sprite.save(args.output / f"{name}.webp", "WEBP", lossless=True, quality=90)
            if args.contact:
                write_contact_sheet(args.contact, sprites, layout)
    except (OSError, ValueError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
