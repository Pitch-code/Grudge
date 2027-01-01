#!/usr/bin/env bash
# Two-row hand on phones: checks everything first, then publishes.
# Nothing on the live site changes until the build and the tests have passed.
set -euo pipefail
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
SELF="$(basename "$0")"
fail() { echo; echo "STOPPED: $1"; echo "Send Claude a screenshot of this screen."; exit 1; }
trap 'fail "something went wrong at line $LINENO"' ERR

echo "1/6 Adding the changes"
[ -f frontend/.env ] || fail "frontend/.env is missing"
if grep -q twoRows frontend/src/utils/handLayout.ts; then
  echo "    already added"
else
  sed -n '/^__PATCH__$/,$p' "$0" | tail -n +2 | base64 -d | gunzip > /tmp/table.patch || fail "the file is incomplete, upload it again"
  echo "99047d20fdb06f9e1307c981732486cc949a813b18efbf22f0089c586cdbb353  /tmp/table.patch" | sha256sum -c --quiet || fail "the file is incomplete, upload it again"
  git apply --check /tmp/table.patch || fail "the code here is different from GitHub"
  git apply /tmp/table.patch
fi

echo "2/6 Checking packages"
[ -d frontend/node_modules/vite ] || (cd frontend && npm ci --no-audit --no-fund >/dev/null)
[ -x game-server/node_modules/.bin/wrangler ] || (cd game-server && npm install --no-audit --no-fund >/dev/null)

echo "3/6 Testing (about 10 seconds)"
(cd frontend && npx vitest run ../shared/__tests__/rummy.test.ts ../game-server/src/social.test.ts ../shared/__tests__/gin.test.ts ../shared/__tests__/shed.test.ts ../shared/__tests__/watchers.test.ts ../shared/__tests__/durak.test.ts ../shared/__tests__/hearts.test.ts ../shared/__tests__/eights.test.ts ../shared/__tests__/computerNames.test.ts) > /tmp/title-test.log 2>&1 || { tail -30 /tmp/title-test.log; fail "a test failed"; }

echo "4/6 Building"
(cd frontend && npm run build) > /tmp/table-build.log 2>&1 || { tail -30 /tmp/table-build.log; fail "the build failed"; }

echo "5/6 Publishing"
if [ -z "${CLOUDFLARE_API_TOKEN:-}" ]; then
  read -rsp "Paste Cloudflare token: " CLOUDFLARE_API_TOKEN; echo
fi
export CLOUDFLARE_API_TOKEN
W="$PWD/game-server/node_modules/.bin/wrangler"
# Only the website changed, so the game server is left as it is.
(cd frontend && "$W" deploy) || fail "the website was not published"

echo "6/6 Saving to GitHub"
git rm -q --cached --ignore-unmatch "$SELF"
git add -A -- . ":!$SELF"
git diff --cached --quiet || git commit -qm "Show a big Mercy hand in two rows on phones"
rm -f "$SELF"
git push -q || echo "Published, but not saved to GitHub. Tell Claude."
echo
echo "DONE: https://mercydeck.com"
exit 0
__PATCH__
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
