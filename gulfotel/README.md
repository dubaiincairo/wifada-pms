# Wifada PMS (وِفادة) by Gulfotel

Wifada is Gulfotel's hotel property-management system. **It is based on Kamra PMS**
(https://github.com/Kamra-PMS/kamra-pms), used under the Apache License 2.0. Kamra's
`license.txt` and notices are kept unchanged in this repository. "Kamra" and the Kamra
mark are trademarks of the Kamra project; this product is not the Kamra project and is
not endorsed by it.

## How this fork stays current
Branch `wifada` = upstream Kamra release (`main`) + `gulfotel/rebrand.py`.

```
git fetch upstream main            # upstream = https://github.com/Kamra-PMS/kamra-pms
git checkout wifada && git merge upstream/main
python3 gulfotel/rebrand.py        # idempotent; re-applies names, logos, colours, /pms
(cd frontend && npm ci && npm run build)   # rebuild the bundled screens (kamra/public/frontend)
git commit -am "Sync Kamra vX.Y.Z + rebrand" && git push
```
Then on the Gulfotel server: `sudo /opt/kamra/install.sh update` (its `apps.json` points at
`dubaiincairo/nuzul-pms`, branch `wifada`).

## What the rebrand changes
- Every visible "Kamra" → "Wifada" (Arabic: "وِفادة") in screens, translations, titles, manifest.
- Kamra's paid cloud services shown with neutral names (Verify, Connect, Enterprise).
- Browser address `/pms` (the server keeps `/kamra`; the Gulfotel proxy maps it and redirects old links).
- Gulfotel logo/icons and Gulfotel cobalt brand colours.
- Left unchanged on purpose (they are data, not text): DocType and Role names, `X-Kamra-*`
  webhook headers, Python module paths.
