import { z } from 'zod';

export const updatePlatformUploadScanningSchema = z.object({
  enabled: z.boolean(),
});
