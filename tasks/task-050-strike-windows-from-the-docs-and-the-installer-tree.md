---
id: task-050
kind: task
title: 'Strike Windows from the user docs and the installer tree'
created: 2026-11-28
---

The owner struck Windows (2026-11-27) and the release workflow no longer builds it, but the repository still offers it. Upheld by the PR#56 review, at c48eb5c:

- `INSTALLATION.md`: lines 14, 17-19, 97 and 121-124 recommend a Windows installer and describe how to uninstall it.
- `README.md`: lines 54, 106-108, 145, 384 and the German copy around 446 claim Windows installers.
- `package.json:19`: the `installer:stage` script runs `installer/build-nsis.js`.
- The `installer/nsis/` tree, `installer/build-nsis.js`, `installer/inetc_plugin/` and the Windows steps in `installer/BUILD_DMG_INSTRUCTIONS.md`.
- `.gitignore` lines 62-69 (the .exe exceptions), and the 7-Zip notice in `LICENSE:34` and `installer/nsis/THIRD_PARTY_NOTICES.txt`, which follow the tree.

No published release ever carried an .exe, so nothing shipped is wrong. The docs offer a build that does not exist. Remove the Windows material in one change, and check that the macOS package build still passes.
