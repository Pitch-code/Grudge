#!/usr/bin/env bash
# Fixes from tester feedback: checks everything first, then publishes.
# Nothing on the live site changes until the build and the tests have passed.
set -euo pipefail
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
SELF="$(basename "$0")"
fail() { echo; echo "STOPPED: $1"; echo "Send Claude a screenshot of this screen."; exit 1; }
trap 'fail "something went wrong at line $LINENO"' ERR

echo "1/6 Adding the changes"
[ -f frontend/.env ] || fail "frontend/.env is missing"
if grep -q boot-hint frontend/index.html; then
  echo "    already added"
else
  sed -n '/^__PATCH__$/,$p' "$0" | tail -n +2 | base64 -d | gunzip > /tmp/table.patch || fail "the file is incomplete, upload it again"
  echo "3b03d52cddf4d62ce479de6bceb640c0c22f93f062d5f212f260489efd41a261  /tmp/table.patch" | sha256sum -c --quiet || fail "the file is incomplete, upload it again"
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
git diff --cached --quiet || git commit -qm "Fix card hover, label draw cards, loading hint"
rm -f "$SELF"
git push -q || echo "Published, but not saved to GitHub. Tell Claude."
echo
echo "DONE: https://mercydeck.com"
exit 0
__PATCH__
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
b0lweEeq7HGGvQR2iiTh//n/GoczGAAA
