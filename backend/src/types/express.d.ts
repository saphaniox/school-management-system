import type { Role } from '../utils/roles.js';
import type { PlatformAdminIdentity } from '../models/platform-admin.model.js';

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        school_id: string;
        email: string;
        full_name: string;
        phone: string | null;
        photo_url: string | null;
        role: Role;
        must_change_password: boolean;
        preferred_language: string;
      };
      sessionTokenHash?: string;
      platformAdmin?: PlatformAdminIdentity;
      platformAdminSessionTokenHash?: string;
    }
  }
}

export {};
