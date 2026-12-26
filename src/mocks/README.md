# Demo data

Everything in this folder is **sample data for the frontend demo**. None of it is
a real customer, order, payment or setting.

- Pages never import these files directly; they read them through
  `src/services/*` (or the stores in `src/stores/*`). Those services are the
  only place to change when the NestJS API is connected.
- `menu.ts`, `site-content.ts`, `storefront-home.ts` and
  `storefront-policies.ts` hold the content the future Website CMS will manage.
- `tax.ts` is demo tax data standing in for the tax breakdown the backend will
  return; the frontend has no tax rules of its own.
- `admin-menu.ts` and `manager-menu.ts` hold the owner-side and staff-side
  availability states shown in those designs.
- `auth.ts` holds the stand-in signed-in people for the three areas.
