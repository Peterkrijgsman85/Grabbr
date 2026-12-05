'use strict';
const path = require('node:path');

const REVEAL_POLICY = Object.freeze([
  Object.freeze({ key: 'export', pathKey: 'exportPath', description: 'geëxporteerde afbeelding' }),
  Object.freeze({ key: 'project', pathKey: 'projectPath', description: 'bewerkbaar project' }),
  Object.freeze({ key: 'source', pathKey: 'sourcePath', description: 'door Grabbr beheerde bronafbeelding' })
]);

function chooseHistoryRevealCandidate(item, available = {}) {
  if (!item || typeof item !== 'object') return null;
  for (const entry of REVEAL_POLICY) {
    const filePath = item[entry.pathKey];
    if (available[entry.key] === true && typeof filePath === 'string' && filePath.trim()) {
      return { kind: entry.key, filePath, description: entry.description };
    }
  }
  return null;
}

function revealLabel(platform) {
  if (platform === 'darwin') return 'Toon in Finder';
  if (platform === 'win32') return 'Tonen in Verkenner';
  return 'Tonen in bestandsbeheer';
}

function absoluteForPlatform(filePath, platform) {
  return platform === 'win32' ? path.win32.isAbsolute(filePath) : path.posix.isAbsolute(filePath);
}

function createHistoryRevealHandler({ historyStore, fs, shell, platform } = {}) {
  if (!historyStore || !fs || !shell || typeof shell.showItemInFolder !== 'function') throw new TypeError('Ongeldige history reveal-configuratie.');
  return async function revealHistoryItem(id) {
    if (typeof id !== 'string' || !id) return { ok: false, reason: 'Ongeldig history-item.' };
    const item = historyStore.get(id);
    if (!item) return { ok: false, reason: 'History-item bestaat niet meer.' };
    const available = await historyStore.availability(item);
    const candidate = chooseHistoryRevealCandidate(item, available);
    if (!candidate) return { ok: false, reason: 'De export, het project en de beheerde bron ontbreken. Het bestand kan niet worden getoond.' };
    if (!absoluteForPlatform(candidate.filePath, platform)) return { ok: false, reason: 'Het opgeslagen bestandspad is ongeldig.' };
    try {
      const stat = await fs.stat(candidate.filePath);
      if (typeof stat?.isFile === 'function' && !stat.isFile()) return { ok: false, reason: `De ${candidate.description} is geen bestand.` };
      shell.showItemInFolder(candidate.filePath);
      return { ok: true, kind: candidate.kind };
    } catch (error) {
      return { ok: false, reason: `De ${candidate.description} kon niet worden getoond: ${error?.message || 'het bestand bestaat niet meer.'}` };
    }
  };
}

module.exports = { REVEAL_POLICY, chooseHistoryRevealCandidate, revealLabel, absoluteForPlatform, createHistoryRevealHandler };
