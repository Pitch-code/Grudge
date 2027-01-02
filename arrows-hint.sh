#!/usr/bin/env bash
# Hint box off the cards, bigger direction arrows: checks everything first, then publishes.
# Nothing on the live site changes until the build and the tests have passed.
set -euo pipefail
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
SELF="$(basename "$0")"
fail() { echo; echo "STOPPED: $1"; echo "Send Claude a screenshot of this screen."; exit 1; }
trap 'fail "something went wrong at line $LINENO"' ERR

echo "1/6 Adding the changes"
[ -f frontend/.env ] || fail "frontend/.env is missing"
if grep -q mt-tip frontend/src/components/game/MercyTable.vue; then
  echo "    already added"
else
  sed -n '/^__PATCH__$/,$p' "$0" | tail -n +2 | base64 -d | gunzip > /tmp/table.patch || fail "the file is incomplete, upload it again"
  echo "533de9a2b2ea8374488d7012d462470e54e60bf7ac36ab638da1e40fedadfadb  /tmp/table.patch" | sha256sum -c --quiet || fail "the file is incomplete, upload it again"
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
git diff --cached --quiet || git commit -qm "Move the Mercy hint off the cards, redraw the direction arrows"
rm -f "$SELF"
git push -q || echo "Published, but not saved to GitHub. Tell Claude."
echo
echo "DONE: https://mercydeck.com"
exit 0
__PATCH__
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
G7iBLgAA
