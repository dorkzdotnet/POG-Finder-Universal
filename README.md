# POG Finder Universal

Developed by Brennan Burrington.

An independent, browser-based planogram lookup tool. The application processes the PDFs that users select entirely on their own device. No planogram PDFs, product indexes, or store data are included in this repository.

The Android edition is maintained separately.

Web edition: beta; physical iPhone/iPad camera and browser testing is pending.

## Universal v1.14

- Hybrid spotlight keeps the original product images dimmed behind an intense RGB lamp and ring, with dark gradient edges.
- Home orbit is independent of the spotlight preference. The orbit rests when RGB motion is disabled and yields to the scan/import controls on short screens.
- Live camera and photo scanning accept only a barcode present in the local index; unmatched scans stay in the camera view.
- Successful PDF imports report whether the full PDF was saved on the device.
- Page mode includes **Barcodes**, exporting a local US Letter PDF with a Code 128 barcode, product name, SKU and location for each distinct placement on the current PDF page. Multiple homes are printed separately.
- Best-effort online price uses only the public PetSmart.ca SKU permalink. A live, unambiguous CAD price for that exact SKU is required; blocked cross-origin, offline or unverified prices show “Price unavailable”. The link remains usable and scanning is not delayed. No planograms or UPC indexes are sent with the price request.

Regression checks: `node tests/v114-unit.cjs`. Optional browser smoke test: install Playwright and Chromium, then run `CHROMIUM=/path/to/chromium python tests/v114-smoke.py`.
