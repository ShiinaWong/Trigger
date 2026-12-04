// antigravity models are two-dimensional: family × strength, composed into
// `<family>-<strength>` for the agentapi control plane. tier availability
// probe-verified per family; flash_lite is a flat alias with no tiers.
export const AGY_MATRIX: Record<string, string[]> = {
  'gemini-4-hydrogen': ['low', 'medium', 'high'],
  'gemini-4-neon': ['low', 'medium', 'high', 'xhigh'],
  'gemini-4-carbon': ['low', 'medium', 'high'],
  'claude-opus-5-5': ['low', 'medium', 'high', 'max'],
  'claude-sonnet-5-5': ['low', 'medium', 'high'],
  'flash_lite': [],
};

/** split a composed model id back into family+strength; strength '' means family default */
export function parseAgyModel(model: string): { family: string; strength: string } {
  for (const fam of Object.keys(AGY_MATRIX)) {
    if (model === fam) return { family: fam, strength: '' };
    if (model.startsWith(fam + '-')) return { family: fam, strength: model.slice(fam.length + 1) };
  }
  return { family: '', strength: '' };
}
