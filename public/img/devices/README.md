# Device SVG Assets

Copyright © 2024 Meshtastic LLC. All Rights Reserved.

## Asset License Exception

While the code in this repository is licensed under the GNU GPLv3, the device illustrations contained in this directory are not covered by the GPLv3.

These assets are proprietary and protected by international copyright laws. Unauthorized reproduction, distribution, modification, or use of these assets is strictly prohibited except as Meshtastic LLC permits in writing.

Each file is an original illustration of a device sold by its manufacturer. The drawing is Meshtastic's work. The product it depicts, and that manufacturer's own logos, marks, and trade dress, remain theirs, and this notice grants no right to either.

## Exporting device SVGs

These images are drawn by browsers, by the Android, desktop, web and Apple apps, and by [meshtastic/3d-assets](https://github.com/meshtastic/3d-assets), which builds a 3D model from each one. To look the same everywhere:

1. Draw the front of the device, straight on, at its real proportions, one device per file. 3d-assets scales the outline to the device's width.
2. Convert all text to outlines. The desktop and web apps do not draw `<text>`.
3. Use flat colors and gradients. Avoid filters and effects (drop shadows, blurs, glows), and use no placed raster images, external fonts or links.
4. Keep the root `viewBox`; the apps size the image from it.
5. Name the file as the device's entry in the hardware list's `images`, for example `heltec-v3.svg`.

Export settings:

- Illustrator: File > Export > Export As > SVG, with Styling set to Internal CSS and Font set to Convert to Outlines. Keep Internal CSS: 3d-assets matches parts by the `cls-N` class names.
- Inkscape: convert text with Path > Object to Path, then save as Plain SVG.
- Figma: export as SVG with Outline text on.

Re-exporting from Illustrator can renumber the `cls-N` classes. Before replacing an image, check whether its 3d-assets spec matches on classes (`class =` in `models/specs/<name>.toml`), and if it does, say so on the PR so the spec can be updated with it.

The desktop and web apps draw with Skia, which ignores `<style>`. The site build copies every class rule onto its elements as attributes, so an image is served correctly as committed. `pnpm test` fails on CSS the build cannot copy (selectors other than `.class`, `!important`, `<style media>`, or properties with no matching attribute).

To apply the same rewrite to the files in the repo:

```bash
node scripts/inline-svg-styles.ts            # rewrite files in public/img/devices
node scripts/inline-svg-styles.ts --check    # list files that would change
```

The rewrite is safe to rerun. It copies only SVG presentation properties, and a class rule outranks an attribute in browsers, so browser rendering does not change.
