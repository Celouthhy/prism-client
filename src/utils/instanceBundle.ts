import JSZip from 'jszip';
import type { ClientProfile, StagedPack } from '../types/prism';
import type { ManagedFileEntry } from './prismInstanceLogic';
import { buildPerformanceMcpack, buildVisualMcpack } from './packBuilder';

export async function buildPrismInstanceBundle(
  profile: ClientProfile,
  packs: StagedPack[],
  files: ManagedFileEntry[],
  targetBedrockVersion: string
): Promise<{ blob: Blob; fileName: string }> {
  const zip = new JSZip();

  zip.file(
    'prism_instance_manifest.json',
    JSON.stringify(
      {
        schema: 'prism-instance-bundle-v1',
        profileName: profile.name,
        targetBedrockVersion,
        exportedAt: new Date().toISOString(),
        safetyPolicy:
          'Never overwrites or migrates the original com.mojang.minecraftpe installation. Apply inside an isolated Work Profile, Private Space, or test world copy.',
        enabledModules: profile.modules.filter((m) => m.enabled).map((m) => m.id),
        queuedPacks: packs.filter((p) => p.enabledInWorkspace).map((p) => p.fileName),
      },
      null,
      2
    )
  );

  for (const file of files) {
    zip.file(`config/${file.path}`, file.content);
  }

  const visPack = await buildVisualMcpack(profile.visuals, profile.zoom, targetBedrockVersion);
  zip.file(`resource_packs/${visPack.fileName}`, visPack.blob);

  const perfPack = await buildPerformanceMcpack(profile.performance);
  zip.file(`resource_packs/${perfPack.fileName}`, perfPack.blob);

  zip.file(
    'README_INSTANCE_SETUP.txt',
    [
      'PRISM CLIENT — Independent Instance Bundle',
      '==========================================',
      'Contents:',
      '  - config/options.txt               (Bedrock options template)',
      '  - config/global_resource_packs.json',
      '  - config/fogs/prism_atmosphere.json',
      '  - config/ui/prism_hud_layout.json',
      '  - config/render_controllers/prism_highlight_config.json',
      '  - resource_packs/*.mcpack          (Real importable Bedrock packs)',
      '',
      'How to keep your original Minecraft safe:',
      '  1. Set up an Android 15 Private Space, Work Profile (e.g. Island/Shelter), or OEM Dual App.',
      '  2. Install Minecraft Bedrock inside that isolated profile.',
      '  3. Open the .mcpack files from resource_packs/ inside THAT isolated instance only.',
      '  4. Always keep a copy of any important world in PRISM Worlds (IndexedDB backup).',
    ].join('\n')
  );

  const slug = profile.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'prism';
  const blob = await zip.generateAsync({ type: 'blob' });
  return { blob, fileName: `prism_instance_${slug}.zip` };
}
