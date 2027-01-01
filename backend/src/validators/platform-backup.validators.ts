import { z } from 'zod';

export const platformBackupRestoreSchema = z.object({
  mode: z.enum(['replace', 'merge']),
}).strict();
