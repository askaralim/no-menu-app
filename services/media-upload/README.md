# No Menu media upload service

Small Node.js service for issuing short-lived OSS PUT URLs. It verifies the caller's Supabase access token, calls `get_my_tenants` with that user's auth context, and uses the ECS instance RAM role to sign uploads. It does not store a permanent Alibaba Cloud AccessKey.

## API

`POST /api/media/upload-url`

Headers:

- `Authorization: Bearer <Supabase access token>`
- `Content-Type: application/json`

Body:

```json
{
  "tenantId": "tenant UUID",
  "objectPath": "prod/tenants/tenant UUID/drinks/drink UUID/upload UUID.jpg",
  "contentType": "image/jpeg",
  "contentLength": 123456
}
```

The service accepts JPEG, PNG, and WebP paths under `prod/tenants/{tenantId}/covers`, `prod/tenants/{tenantId}/drinks/{drinkId}`, or `prod/events/{tenantId}/{eventId}`, up to 2MB as declared by the client. Legacy tenant-rooted paths remain accepted while older clients are in circulation. The returned PUT request must include the exact `Content-Type` header.

Storefront logos use `prod/tenants/{tenantId}/logos/{uploadId}.jpg` with `image/jpeg` and the existing tenant authorization check. Both merchant clients export a 512 × 512 JPEG and save its CDN URL with the store profile. The signing endpoint validates the path, declared MIME type and declared byte length.

`prod/companies/{companyId}/{file}` is a platform logo path. It does not take `tenantId`. The service checks `is_super_admin` before signing, and Web Admin stores the returned CDN URL with `admin_set_drink_company_logo`.

`POST /api/media/promote-product-image` is restricted to platform super admins. It copies a merchant drink image from OSS, or imports a legacy image from this project's public Supabase Storage, into `prod/products/{productId}/{uploadId}.{ext}` and updates `drink_products.image_url` through the authenticated `admin_set_drink_product_image` RPC.

`POST /api/media/promote-tenant-cover` is also restricted to platform super admins. It imports a legacy Supabase Storage cover into `prod/tenants/{tenantId}/covers/{uploadId}.{ext}` and updates `tenants.cover_image_url` through `admin_set_tenant_cover_image`.

```json
{
  "productId": "product UUID",
  "sourceImageUrl": "https://img.nomenuapp.com/prod/tenants/.../drinks/.../source.jpg"
}
```

## ECS configuration

Copy `.env.example` to `/etc/nomenu-media-upload.env`, set production values, and restrict it to root (`chmod 600`). Set `CORS_ORIGINS` to every Web Admin origin, comma-separated. The service binds only to `127.0.0.1`; expose it through the checked-in Nginx location.

The RAM role is loaded through ECS IMDSv2 by `@alicloud/credentials`. No `OSS_ACCESS_KEY_ID` or `OSS_ACCESS_KEY_SECRET` is used.

## Verification

```sh
npm ci
npm test
curl http://127.0.0.1:8787/healthz
```

The 2MB check protects normal Web/POS clients and rejects incorrect declarations at the signing endpoint. OSS PUT presigned URLs do not support a `content-length-range` policy, so a hostile custom client could lie about the size. Use a proxy upload or POST policy if a hard OSS-side byte limit becomes mandatory.
