import assert from 'node:assert/strict';
import test from 'node:test';

process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/test';
process.env.TENANT_RUNTIME_SECRET ??= 'test-runtime-secret-for-web-push-tests';
const { encryptWebPushPayload, isValidPushEndpoint } = await import('./web-push.service.js');

test('web push encryption matches the RFC 8291 example vector', () => {
  const subscription = {
    endpoint: 'https://push.example.net/push/example',
    keys: {
      p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
      auth: 'BTBZMqHH6r4Tts7J_aSIgg',
    },
  };
  const result = encryptWebPushPayload(
    subscription,
    Buffer.from('When I grow up, I want to be a watermelon', 'utf8'),
    {
      senderPrivateKey: Buffer.from('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', 'base64url'),
      salt: Buffer.from('DGv6ra1nlYgDCS1FRnbzlw', 'base64url'),
    }
  );
  assert.equal(result.toString('base64url'), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});

test('web push only accepts HTTPS browser push service endpoints', () => {
  assert.equal(isValidPushEndpoint('https://fcm.googleapis.com/fcm/send/example'), true);
  assert.equal(isValidPushEndpoint('https://updates.push.services.mozilla.com/wpush/example'), true);
  assert.equal(isValidPushEndpoint('http://fcm.googleapis.com/fcm/send/example'), false);
  assert.equal(isValidPushEndpoint('https://127.0.0.1/'), false);
});
