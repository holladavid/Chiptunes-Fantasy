// Release-Abnahmen binden Berichte an exakte SHA-256-Werte der Quelldateien. Sie werden
// erst direkt vor dem Tag geprüft (npm run test:release), nicht bei jeder Änderung (npm test).
export const releaseOnly = process.env.npm_lifecycle_event === 'test:release'
    ? false
    : 'Release-Abnahme: nur mit npm run test:release';
