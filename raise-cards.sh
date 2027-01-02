#!/usr/bin/env bash
# Raise the cards you can play: checks everything first, then publishes.
# Nothing on the live site changes until the build and the tests have passed.
set -euo pipefail
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
SELF="$(basename "$0")"
fail() { echo; echo "STOPPED: $1"; echo "Send Claude a screenshot of this screen."; exit 1; }
trap 'fail "something went wrong at line $LINENO"' ERR

echo "1/6 Adding the changes"
[ -f frontend/.env ] || fail "frontend/.env is missing"
if grep -q "stand up out of the hand" frontend/src/components/game/HandFan.vue; then
  echo "    already added"
else
  sed -n '/^__PATCH__$/,$p' "$0" | tail -n +2 | base64 -d | gunzip > /tmp/table.patch || fail "the file is incomplete, upload it again"
  echo "2bcc2ee9fdc0f25df6f33a2b2d1d26278339d4b8421b32f05ec3097253c5ae2a  /tmp/table.patch" | sha256sum -c --quiet || fail "the file is incomplete, upload it again"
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
git diff --cached --quiet || git commit -qm "Raise the cards you can play on your turn"
rm -f "$SELF"
git push -q || echo "Published, but not saved to GitHub. Tell Claude."
echo
echo "DONE: https://mercydeck.com"
exit 0
__PATCH__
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
