import assert from 'node:assert/strict'
import test from 'node:test'
import { MAX_IMAGE_BYTES, parseBearerToken, validateUploadRequest } from '../src/upload-request.js'

const tenantId = '1cff208a-1234-4abc-8def-1234567890ab'
const drinkId = '831db2a1-5678-4abc-8def-1234567890ab'

test('accepts a square JPEG logo path only for its own tenant', () => {
  const request = {
    tenantId,
    objectPath: `prod/tenants/${tenantId}/logos/upload-id.jpg`,
    contentType: 'image/jpeg',
    contentLength: 64000,
  }
  assert.equal(validateUploadRequest(request).kind, 'tenant')
  assert.throws(() => validateUploadRequest({ ...request, tenantId: drinkId }), /路径无效/)
  assert.throws(() => validateUploadRequest({ ...request, contentType: 'image/png' }), /格式不一致/)
})

test('accepts a canonical tenant drink image request', () => {
  assert.deepEqual(validateUploadRequest({
    tenantId,
    objectPath: `prod/tenants/${tenantId}/drinks/${drinkId}/upload-id.jpg`,
    contentType: 'image/jpeg',
    contentLength: MAX_IMAGE_BYTES,
  }), {
    kind: 'tenant',
    tenantId,
    objectPath: `prod/tenants/${tenantId}/drinks/${drinkId}/upload-id.jpg`,
    contentType: 'image/jpeg',
    contentLength: MAX_IMAGE_BYTES,
  })
})

test('accepts canonical cover and event image requests', () => {
  assert.equal(validateUploadRequest({
    tenantId,
    objectPath: `prod/tenants/${tenantId}/covers/upload-id.webp`,
    contentType: 'image/webp',
    contentLength: 10,
  }).tenantId, tenantId)
  assert.equal(validateUploadRequest({
    tenantId,
    objectPath: `prod/events/${tenantId}/${drinkId}/upload-id.png`,
    contentType: 'image/png',
    contentLength: 10,
  }).tenantId, tenantId)
})

test('keeps accepting legacy paths during rollout', () => {
  assert.equal(validateUploadRequest({
    tenantId,
    objectPath: `${tenantId}/cover/____.png`,
    contentType: 'image/png',
    contentLength: 10,
  }).objectPath, `${tenantId}/cover/____.png`)
})

test('accepts deterministic legacy tenant UUID-shaped identifiers', () => {
  const legacyTenantId = '00000000-0000-0000-0000-000000000001'
  assert.equal(validateUploadRequest({
    tenantId: legacyTenantId,
    objectPath: `${legacyTenantId}/drinks/${drinkId}/_________.png`,
    contentType: 'image/png',
    contentLength: 1_823_938,
  }).tenantId, legacyTenantId)
})

test('rejects another tenant prefix and traversal-like paths', () => {
  assert.throws(() => validateUploadRequest({
    tenantId,
    objectPath: `${drinkId}/cover/../secret.jpg`,
    contentType: 'image/jpeg',
    contentLength: 10,
  }), /图片路径无效/)
})

test('rejects oversized images and mismatched extensions', () => {
  assert.throws(() => validateUploadRequest({
    tenantId,
    objectPath: `${tenantId}/cover/bar.png`,
    contentType: 'image/png',
    contentLength: MAX_IMAGE_BYTES + 1,
  }), /2MB/)
  assert.throws(() => validateUploadRequest({
    tenantId,
    objectPath: `${tenantId}/cover/bar.jpg`,
    contentType: 'image/webp',
    contentLength: 10,
  }), /扩展名/)
})

test('accepts a company logo path without a tenant id', () => {
  const companyId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
  assert.deepEqual(validateUploadRequest({
    objectPath: `prod/companies/${companyId}/logo.png`,
    contentType: 'image/png',
    contentLength: 10,
  }), {
    kind: 'company_logo',
    companyId,
    tenantId: null,
    objectPath: `prod/companies/${companyId}/logo.png`,
    contentType: 'image/png',
    contentLength: 10,
  })
})

test('accepts a product pool image path without a tenant id', () => {
  const productId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
  assert.deepEqual(validateUploadRequest({
    objectPath: `prod/products/${productId}/label.jpg`,
    contentType: 'image/jpeg',
    contentLength: 10,
  }), {
    kind: 'product_image',
    productId,
    tenantId: null,
    objectPath: `prod/products/${productId}/label.jpg`,
    contentType: 'image/jpeg',
    contentLength: 10,
  })
})

test('rejects company logo paths outside the OSS prefix', () => {
  assert.throws(() => validateUploadRequest({
    objectPath: 'prod/companies/../secret.png',
    contentType: 'image/png',
    contentLength: 10,
  }), /图片路径无效/)
})

test('accepts isolated campaign media paths without a tenant id', () => {
  const campaignId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
  assert.deepEqual(validateUploadRequest({
    objectPath: `prod/campaigns/${campaignId}/detail-1/upload.png`,
    contentType: 'image/png',
    contentLength: 100,
  }), {
    kind: 'campaign_media',
    campaignId,
    assetRole: 'detail-1',
    tenantId: null,
    objectPath: `prod/campaigns/${campaignId}/detail-1/upload.png`,
    contentType: 'image/png',
    contentLength: 100,
  })
})

test('accepts the third campaign detail image and rejects unsupported slots', () => {
  const body = {
    objectPath: 'prod/campaigns/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee/detail-3/upload.jpg',
    contentType: 'image/jpeg',
    contentLength: 499044,
  }
  assert.equal(validateUploadRequest(body).assetRole, 'detail-3')
  assert.throws(() => validateUploadRequest({
    ...body, objectPath: body.objectPath.replace('/detail-3/', '/detail-4/'),
  }), /图片路径无效/)
})

test('requires a strict bearer token', () => {
  assert.equal(parseBearerToken('Bearer abc.def'), 'abc.def')
  assert.throws(() => parseBearerToken('Basic abc'), /登录凭证/)
})
