import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { nativeBackground } from './test-support/native-background.js';

it.runIf(process.platform === 'win32')('runs native Windows background tools without a Unix runtime artifact', async () => {
  const root = mkdtempSync(join(tmpdir(), 'bg-win-'));
  vi.stubEnv('PI_CODING_AGENT_DIR', root);
  try {
    const host = await nativeBackground();
    try {
      const job = { command: 'echo windows-ok', callback: false };
      const launch = await host.execute('bg_task_spawn', job);
      expect(launch).toMatch(/bgs_[\w-]+/);
      const batch: string = await host.execute('bg_task_spawn_batch', { jobs: [job, job] });
      const id = launch.match(/bgs_[\w-]+/)![0];
      const ids = [id, ...Array.from(batch.matchAll(/Job \d+: (bg_[\w-]+)/g), match => match[1])];
      expect(ids, batch).toHaveLength(3);
      await vi.waitFor(async () => {
        expect(host.readDurableTask(id)?.terminalRevision).toBeGreaterThan(0);
        for (const batchId of ids.slice(1)) expect(await host.execute('bg_task_log', { id: batchId })).toContain('windows-ok');
      }, { timeout: 5000 });
      const wait = await host.execute('wait_for_operations', { task_ids: [id], continuation_note: 'Check Windows output' });
      expect(wait).toMatch(/ready/i);
      expect(await host.execute('bg_task_status', { id })).toContain(id);
      const list = await host.execute('bg_task_list', {});
      for (const id of ids) {
        expect(list).toContain(id);
        expect(await host.execute('bg_task_log', { id })).toContain('windows-ok');
      }
    } finally { await host.close(); }
  } finally {
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  }
}, 20000);
