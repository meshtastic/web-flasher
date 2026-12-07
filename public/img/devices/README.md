# Device SVG Assets

Copyright © 2024 Meshtastic LLC. All Rights Reserved.

## Asset License Exception

While the code in this repository is licensed under the GNU GPLv3, the device illustrations contained in this directory are not covered by the GPLv3.

These assets are proprietary and protected by international copyright laws. Unauthorized reproduction, distribution, modification, or use of these assets is strictly prohibited except as Meshtastic LLC permits in writing.

Each file is an original illustration of a device sold by its manufacturer. The drawing is Meshtastic's work. The product it depicts, and that manufacturer's own logos, marks, and trade dress, remain theirs, and this notice grants no right to either.

## SVG Export Guidelines

The apps render these files with Skia on desktop and web, which ignores `<style>` blocks, `<text>` and external references. A shape painted only by a CSS class shows up black there.

1. Paint with presentation attributes (`fill`, `stroke`, `stroke-width`, ...) on each element. A `<style>` block is fine as long as every class rule is mirrored as an attribute.
2. Give stroke-only shapes an explicit `fill="none"`.
3. Convert text to paths before export.
4. No CSS variables, `currentColor`, external fonts or linked images.

The site build mirrors every device SVG's class rules onto its elements as attributes, so a new image is served correctly as committed. `pnpm test` fails on an SVG that uses CSS the build cannot mirror (selectors other than `.class`, `!important`, `<style media>`, or non-presentation properties).

To apply the same rewrite to the files in the repo:

```bash
node scripts/inline-svg-styles.ts            # rewrite files in public/img/devices
node scripts/inline-svg-styles.ts --check    # list files that would change
```

The rewrite is safe to rerun and never changes how a browser draws the file, since a class rule outranks an attribute there.
