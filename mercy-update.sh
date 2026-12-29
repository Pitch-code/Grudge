#!/usr/bin/env bash
# Mercy swap update: checks everything first, then publishes.
# Nothing on the live site changes until the build and the tests have passed.
set -euo pipefail
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
SELF="$(basename "$0")"
fail() { echo; echo "STOPPED: $1"; echo "Send Claude a screenshot of this screen."; exit 1; }
trap 'fail "something went wrong at line $LINENO"' ERR

echo "1/6 Adding the changes"
[ -f frontend/.env ] || fail "frontend/.env is missing"
SERVER=$(grep -E '^VITE_GAME_SERVER_URL=' frontend/.env | tail -1 | cut -d= -f2- | tr -d "\"' \r")
SERVER=${SERVER%/}
case "$SERVER" in
  https://uno-game-server*|"") fail "frontend/.env does not point to your own game server" ;;
esac
if [ -f frontend/src/components/game/mercyTips.ts ]; then
  echo "    already added"
else
  sed -n '/^__PATCH__$/,$p' "$0" | tail -n +2 | base64 -d | gunzip > /tmp/mercy.patch || fail "the file is incomplete, upload it again"
  echo "e629c6fc08cf8af0355acfb4162860ebaa86470d799e8ce4d7923e0fbe362b16  /tmp/mercy.patch" | sha256sum -c --quiet || fail "the file is incomplete, upload it again"
  git apply --check /tmp/mercy.patch || fail "the code here is different from GitHub"
  git apply /tmp/mercy.patch
fi

echo "2/6 Checking packages"
[ -d frontend/node_modules/vite ] || (cd frontend && npm ci --no-audit --no-fund >/dev/null)
[ -x game-server/node_modules/.bin/wrangler ] || (cd game-server && npm install --no-audit --no-fund >/dev/null)

echo "3/6 Testing (about 10 seconds)"
(cd frontend && npx vitest run ../shared/__tests__/rummy.test.ts ../game-server/src/social.test.ts ../shared/__tests__/gin.test.ts ../shared/__tests__/shed.test.ts ../shared/__tests__/watchers.test.ts ../shared/__tests__/durak.test.ts ../shared/__tests__/hearts.test.ts ../shared/__tests__/eights.test.ts ../shared/__tests__/computerNames.test.ts) > /tmp/mercy-test.log 2>&1 || { tail -30 /tmp/mercy-test.log; fail "a test failed"; }

echo "4/6 Building"
(cd game-server && npx tsc --noEmit)
(cd frontend && npm run build) > /tmp/mercy-build.log 2>&1 || { tail -30 /tmp/mercy-build.log; fail "the build failed"; }

echo "5/6 Publishing"
if [ -z "${CLOUDFLARE_API_TOKEN:-}" ]; then
  read -rsp "Paste Cloudflare token: " CLOUDFLARE_API_TOKEN; echo
fi
export CLOUDFLARE_API_TOKEN
W="$PWD/game-server/node_modules/.bin/wrangler"
# The server goes first, so the site never offers something the server cannot do.
(cd game-server && "$W" deploy) || fail "the game server was not published. The live site has not changed"
CODE=000
for _ in 1 2 3 4 5 6 7 8 9 10; do
  CODE=$(curl -s -o /dev/null -w '%{http_code}' "$SERVER/cards/rummy/daily?day=$(date -u +%F)" || true)
  [ "$CODE" = 200 ] && break
  sleep 3
done
# The server has to answer before the website may use it.
[ "$CODE" = 200 ] || fail "the game server answered $CODE. The website has not changed"
(cd frontend && "$W" deploy) || fail "the website was not published"

echo "6/6 Saving to GitHub"
git rm -q --cached --ignore-unmatch "$SELF"
git add -A -- . ":!$SELF"
git diff --cached --quiet || git commit -qm "Mercy: clearer hand swap, warning, first-time tips"
rm -f "$SELF"
git push -q || echo "Published, but not saved to GitHub. Tell Claude."
echo
echo "DONE: https://mercydeck.com"
exit 0
__PATCH__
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
uFni3P4WkQ8Vi11VG75tK+b/BZr97q3NJQAA
