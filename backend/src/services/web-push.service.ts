import { createCipheriv, createECDH, createHmac, createPrivateKey, randomBytes, sign } from 'node:crypto';
import { env } from '../config/env.js';

export type BrowserPushSubscription = {
  endpoint: string;
  expirationTime?: number | null;
  keys: { p256dh: string; auth: string };
};

const utf8 = (value: string) => Buffer.from(value, 'utf8');
const b64url = (value: Buffer) => value.toString('base64url');

function hkdfExtract(salt: Buffer, input: Buffer) {
  return createHmac('sha256', salt).update(input).digest();
}

function hkdfExpand(prk: Buffer, info: Buffer, length: number) {
  const blocks: Buffer[] = [];
  let previous = Buffer.alloc(0);
  for (let counter = 1; Buffer.concat(blocks).length < length; counter += 1) {
    previous = createHmac('sha256', prk).update(Buffer.concat([previous, info, Buffer.from([counter])])).digest();
    blocks.push(previous);
  }
  return Buffer.concat(blocks).subarray(0, length);
}

export function encryptWebPushPayload(
  subscription: BrowserPushSubscription,
  payload: Buffer,
  testVectors?: { senderPrivateKey: Buffer; salt: Buffer }
) {
  const receiverPublicKey = Buffer.from(subscription.keys.p256dh, 'base64url');
  const authSecret = Buffer.from(subscription.keys.auth, 'base64url');
  if (receiverPublicKey.length !== 65 || receiverPublicKey[0] !== 4 || authSecret.length < 16) {
    throw new Error('Invalid browser push encryption keys.');
  }
  const sender = createECDH('prime256v1');
  if (testVectors) sender.setPrivateKey(testVectors.senderPrivateKey);
  else sender.generateKeys();
  const senderPublicKey = sender.getPublicKey();
  const sharedSecret = sender.computeSecret(receiverPublicKey);
  const keyInfo = Buffer.concat([utf8('WebPush: info\0'), receiverPublicKey, senderPublicKey]);
  const inputKey = hkdfExpand(hkdfExtract(authSecret, sharedSecret), keyInfo, 32);
  const salt = testVectors?.salt ?? randomBytes(16);
  const prk = hkdfExtract(salt, inputKey);
  const contentKey = hkdfExpand(prk, utf8('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdfExpand(prk, utf8('Content-Encoding: nonce\0'), 12);
  const cipher = createCipheriv('aes-128-gcm', contentKey, nonce);
  const ciphertext = Buffer.concat([cipher.update(Buffer.concat([payload, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const recordSize = Buffer.alloc(4);
  recordSize.writeUInt32BE(4096);
  return Buffer.concat([salt, recordSize, Buffer.from([senderPublicKey.length]), senderPublicKey, ciphertext]);
}

function vapidAuthorization(endpoint: string) {
  const publicKey = Buffer.from(env.WEB_PUSH_VAPID_PUBLIC_KEY!, 'base64url');
  const privateKeyBytes = Buffer.from(env.WEB_PUSH_VAPID_PRIVATE_KEY!, 'base64url');
  if (publicKey.length !== 65 || publicKey[0] !== 4 || privateKeyBytes.length !== 32) {
    throw new Error('Web push VAPID key pair is invalid.');
  }
  const key = createPrivateKey({
    key: {
      kty: 'EC',
      crv: 'P-256',
      d: b64url(privateKeyBytes),
      x: b64url(publicKey.subarray(1, 33)),
      y: b64url(publicKey.subarray(33, 65)),
    },
    format: 'jwk',
  });
  const now = Math.floor(Date.now() / 1000);
  const audience = new URL(endpoint).origin;
  const unsigned = `${b64url(utf8(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))}.${b64url(utf8(JSON.stringify({ aud: audience, exp: now + 12 * 60 * 60, sub: env.WEB_PUSH_SUBJECT })))}`;
  const signature = sign('sha256', utf8(unsigned), { key, dsaEncoding: 'ieee-p1363' });
  const token = `${unsigned}.${b64url(signature)}`;
  return `vapid t=${token}, k=${env.WEB_PUSH_VAPID_PUBLIC_KEY}`;
}

export function isValidPushEndpoint(endpoint: string) {
  try {
    const url = new URL(endpoint);
    const host = url.hostname.toLowerCase();
    return url.protocol === 'https:' && (!url.port || url.port === '443') && !url.username && !url.password && (
      host === 'fcm.googleapis.com'
      || host === 'web.push.apple.com'
      || host.endsWith('.push.services.mozilla.com')
      || host.endsWith('.notify.windows.com')
    );
  } catch {
    return false;
  }
}

export function webPushReady() {
  return Boolean(env.WEB_PUSH_VAPID_PUBLIC_KEY && env.WEB_PUSH_VAPID_PRIVATE_KEY);
}

export async function sendBrowserPush(subscription: BrowserPushSubscription, message: { title: string; body: string; url: string }) {
  if (!webPushReady()) throw new Error('Browser push is not configured.');
  if (!isValidPushEndpoint(subscription.endpoint)) throw new Error('Browser push endpoint is not allowed.');
  const payload = Buffer.from(JSON.stringify({ ...message, icon: '/pwa-192.png', badge: '/pwa-192.png' }), 'utf8');
  const body = encryptWebPushPayload(subscription, payload);
  const response = await fetch(subscription.endpoint, {
    method: 'POST',
    headers: {
      Authorization: vapidAuthorization(subscription.endpoint),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '86400',
      Urgency: 'normal',
    },
    body,
    signal: AbortSignal.timeout(10_000),
  });
  return response.status;
}
