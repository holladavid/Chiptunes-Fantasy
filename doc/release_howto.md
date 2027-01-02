# 📦 Chiptunes Fantasy - Release Workflow

How to prepare and publish a release. Commands and background: [testing.md](testing.md). House rules: [CONTRIBUTING.md](../CONTRIBUTING.md).

## 1. Version

Update both places in `index.html`: the boot header (`**** CHIPTUNES FANTASY V2.0.0 ****`) and `softwareVersion` in the structured data. `npm test` checks that they match and that the release text exists.

## 2. Texts

- `doc/releases/vX.Y.Z-Release-Text.md` for players: what they can see, hear and do. Short and in the project's tone.
- `doc/releases/vX.Y.Z-PR-Text.md` for the audit trail: changes by area, finds along the way, validation with real numbers, known follow-ups.
- `README.md` if controls, library or features changed. `node tools/readme-screenshots.mjs` renews the interface and museum screenshots. Reduce them to 256 colours afterwards, e. g. with `pngquant`: same look, a sixth of the size.
- The pictures in the book if an effect looks different now: `node tools/book-screenshots.mjs`, or with names for single pictures.

## 3. Checks

1. `npm test` and `npm run test:browser`
2. Re-run the acceptance tools whose sources changed. `npm run test:release` names stale reports.
3. `npm run precache`, always last, because it fingerprints the shipped files.
4. `npm run test:release`
5. By hand: iPhone, Android and one desktop browser. Open a tune link, start the demo, use the lock screen, go offline and reload.

## 4. Publish

1. Commit: `chore(release): prepare vX.Y.Z`
2. Open the pull request with the PR text. Wait for both CI jobs.
3. Merge into `main`, tag `vX.Y.Z` and publish the release text.
4. Open the live page once and check the version on the boot screen.
