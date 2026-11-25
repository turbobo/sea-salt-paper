#!/usr/bin/env python3
"""Generate the three card-art tiers and the SW/preload manifest.

Source: public/cards/*.png (original transparent origami cutouts)
Output: public/cards/v2/{mini,sm,lg}/*.webp + public/cards/v2/manifest.json
"""

from __future__ import annotations

import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "public" / "cards"
OUTPUT = SOURCE / "v2"
TIERS = {"mini": 64, "sm": 256, "lg": 512}


def main() -> None:
    sources = sorted(SOURCE.glob("*.png"))
    if not sources:
        raise SystemExit(f"no source card art found in {SOURCE}")

    for tier, edge in TIERS.items():
        (OUTPUT / tier).mkdir(parents=True, exist_ok=True)

    types: dict[str, dict[str, str]] = {}
    precache: list[str] = []
    totals = {tier: 0 for tier in TIERS}

    for source in sources:
        card_type = source.stem.replace("-origami", "")
        image = Image.open(source).convert("RGBA")
        entries: dict[str, str] = {}
        for tier, edge in TIERS.items():
            thumb = image.copy()
            thumb.thumbnail((edge, edge), Image.Resampling.LANCZOS)
            target = OUTPUT / tier / f"{card_type}.webp"
            quality = 90 if tier == "lg" else 88
            thumb.save(target, "WEBP", quality=quality, alpha_quality=90, method=6)
            relative = f"cards/v2/{tier}/{card_type}.webp"
            entries[tier] = relative
            totals[tier] += target.stat().st_size
            if tier in {"mini", "sm"}:
                precache.append(relative)
        types[card_type] = entries

    manifest = {
        "version": "v2",
        "sizes": TIERS,
        "types": types,
        "precache": precache,
    }
    manifest_path = OUTPUT / "manifest.json"
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    for tier in TIERS:
        print(f"{tier}: {totals[tier] / 1024:.0f} KB")
    print(f"manifest: {manifest_path} ({len(types)} types, {len(precache)} precache)")


if __name__ == "__main__":
    main()
