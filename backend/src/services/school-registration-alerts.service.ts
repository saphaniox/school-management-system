import { registryPool } from '../database/registry-pool.js';
import { listActiveSuperAdmins } from '../models/platform-admin.model.js';
import { sendNewSchoolRegistrationAlert } from './email.service.js';
import { sendBrowserPush, webPushReady } from './web-push.service.js';

export async function notifySuperAdminsOfSchoolRegistration(input: {
  schoolName: string;
  schoolCode: string;
  country: string;
  ownerEmail: string;
}) {
  try {
    const admins = await listActiveSuperAdmins();
    await Promise.all(admins.map(async (admin) => {
      await sendNewSchoolRegistrationAlert({ ...input, email: admin.email, fullName: admin.full_name });
    }));

    if (!webPushReady()) return;
    const result = await registryPool.query<{ id: string; endpoint: string; p256dh: string; auth: string }>(
      `SELECT s.id, s.endpoint, s.p256dh, s.auth
         FROM platform_admin_push_subscriptions s
         JOIN platform_admins a ON a.id = s.admin_id
        WHERE a.role = 'super_admin' AND a.disabled_at IS NULL`
    );
    await Promise.all(result.rows.map(async (subscription) => {
      try {
      const status = await sendBrowserPush(
        { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
        {
          title: 'New school registration',
          body: `${input.schoolName} has registered on Sapsms (Saptech School Management System).`,
          url: '/platform/schools',
        }
      );
      if (status === 404 || status === 410) {
        await registryPool.query('DELETE FROM platform_admin_push_subscriptions WHERE id = $1', [subscription.id]);
      } else if (status < 200 || status >= 300) {
        console.error(`New school push alert was rejected with status ${status}.`);
      }
      } catch (error) {
        console.error('Could not send a new school push alert.', error);
      }
    }));
  } catch (error) {
    console.error('New school registration alerts could not be delivered.', error);
  }
}
