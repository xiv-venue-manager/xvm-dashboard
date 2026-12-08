# xvm-api contract copy

`openapi.json` is a copy of `contract/openapi.json` from xiv-venue-manager/xvm-api at commit `ce062c9` (xvm-api branch `feat/content-reports`, PR #285, which includes #284, #262, #283 and #287). Refresh it from `dev` once #284 and #285 have merged.

`lib/api/xvm-api.contract.test.ts` checks `lib/api/xvm-api.ts` against it. To refresh, copy the file from xvm-api's dev branch, update the commit above, run `pnpm --filter web test lib/api/xvm-api.contract`, and fix or record any drift it reports.
