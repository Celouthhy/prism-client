import JSZip from 'jszip';
import type { ManagedFileEntry } from './prismInstanceLogic';
import type {
  FloatingButtonConfig,
  LaunchOptionsConfig,
  ShaderPipelineConfig,
} from './loaderAdapters';

export interface FullBackupPayload {
  schema: 'prism-full-backup-v1';
  exportedAt: string;
  workspaceJson: string | null;
  managedFiles: ManagedFileEntry[];
  shaderPipeline: ShaderPipelineConfig;
  floatingButtons: FloatingButtonConfig[];
  launchOptions: LaunchOptionsConfig;
}

export async function exportFullGameDataBackup(
  managedFiles: ManagedFileEntry[],
  shaderPipeline: ShaderPipelineConfig,
  floatingButtons: FloatingButtonConfig[],
  launchOptions: LaunchOptionsConfig
): Promise<{ blob: Blob; fileName: string }> {
  const zip = new JSZip();
  const workspaceJson = window.localStorage.getItem('prism_client_workspace_v1');

  const payload: FullBackupPayload = {
    schema: 'prism-full-backup-v1',
    exportedAt: new Date().toISOString(),
    workspaceJson,
    managedFiles,
    shaderPipeline,
    floatingButtons,
    launchOptions,
  };

  zip.file('prism_full_backup.json', JSON.stringify(payload, null, 2));
  for (const f of managedFiles) {
    zip.file(`config/${f.path}`, f.content);
  }
  zip.file('config/shaders/prism_shader_pipeline.json', JSON.stringify(shaderPipeline, null, 2));
  zip.file('config/ui/prism_floating_controls.json', JSON.stringify(floatingButtons, null, 2));

  const date = new Date().toISOString().slice(0, 10);
  const blob = await zip.generateAsync({ type: 'blob' });
  return { blob, fileName: `prism_full_backup_${date}.zip` };
}

export async function restoreFullGameDataBackup(
  file: File
): Promise<{ payload?: FullBackupPayload; error?: string }> {
  try {
    const zip = await JSZip.loadAsync(file);
    const entry = zip.file('prism_full_backup.json');
    if (!entry) {
      return { error: 'Backup archive is missing prism_full_backup.json.' };
    }
    const text = await entry.async('text');
    const parsed = JSON.parse(text) as FullBackupPayload;
    if (parsed.schema !== 'prism-full-backup-v1') {
      return { error: 'Unrecognized PRISM backup schema version.' };
    }
    if (parsed.workspaceJson) {
      window.localStorage.setItem('prism_client_workspace_v1', parsed.workspaceJson);
    }
    return { payload: parsed };
  } catch {
    return { error: 'Could not read backup ZIP. Ensure it was created by PRISM CLIENT.' };
  }
}

export async function inspectShaderArchive(file: File): Promise<{
  name: string;
  materialBinCount: number;
  sampleMaterials: string[];
  error?: string;
}> {
  try {
    const zip = await JSZip.loadAsync(file);
    const entries = Object.values(zip.files).filter((f) => !f.dir);
    const bins = entries
      .map((e) => e.name)
      .filter((n) => n.toLowerCase().endsWith('.material.bin'));
    return {
      name: file.name.replace(/\.(mcpack|zip)$/i, ''),
      materialBinCount: bins.length,
      sampleMaterials: bins.slice(0, 10),
    };
  } catch {
    return {
      name: file.name,
      materialBinCount: 0,
      sampleMaterials: [],
      error: 'Could not inspect shader archive. Use a valid .mcpack or .zip file.',
    };
  }
}
