#!/usr/bin/env bash
# New names for computer players: checks everything first, then publishes.
# Nothing on the live site changes until the build and the tests have passed.
set -euo pipefail
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
SELF="$(basename "$0")"
fail() { echo; echo "STOPPED: $1"; echo "Send Claude a screenshot of this screen."; exit 1; }
trap 'fail "something went wrong at line $LINENO"' ERR

echo "1/6 Changing the names"
[ -f frontend/.env ] || fail "frontend/.env is missing"
SERVER=$(grep -E '^VITE_GAME_SERVER_URL=' frontend/.env | tail -1 | cut -d= -f2- | tr -d "\"' \r")
SERVER=${SERVER%/}
case "$SERVER" in
  https://uno-game-server*|"") fail "frontend/.env does not point to your own game server" ;;
esac
if grep -q COMPUTER_NAMES shared/handles.ts 2>/dev/null; then
  echo "    already added"
else
  sed -n '/^__PATCH__$/,$p' "$0" | tail -n +2 | base64 -d | gunzip > /tmp/names.patch || fail "the file is incomplete, upload it again"
  echo "f4fd0b52e6ee66d7bdf3b96ba8a58cda27422f1df278bff10a20f2f5fbb0fa32  /tmp/names.patch" | sha256sum -c --quiet || fail "the file is incomplete, upload it again"
  git apply --check /tmp/names.patch || fail "the code here is different from GitHub"
  git apply /tmp/names.patch
fi

echo "2/6 Checking packages"
[ -d frontend/node_modules/vite ] || (cd frontend && npm ci --no-audit --no-fund >/dev/null)
[ -x game-server/node_modules/.bin/wrangler ] || (cd game-server && npm install --no-audit --no-fund >/dev/null)

echo "3/6 Testing the rules (about 10 seconds)"
(cd frontend && npx vitest run ../shared/__tests__/computerNames.test.ts ../shared/__tests__/shed.test.ts ../shared/__tests__/watchers.test.ts ../shared/__tests__/durak.test.ts ../shared/__tests__/hearts.test.ts ../shared/__tests__/eights.test.ts) > /tmp/names-test.log 2>&1 || { tail -30 /tmp/names-test.log; fail "a test failed"; }

echo "4/6 Building"
(cd game-server && npx tsc --noEmit)
(cd frontend && npm run build) > /tmp/names-build.log 2>&1 || { tail -30 /tmp/names-build.log; fail "the build failed"; }

echo "5/6 Publishing"
if [ -z "${CLOUDFLARE_API_TOKEN:-}" ]; then
  read -rsp "Paste Cloudflare token: " CLOUDFLARE_API_TOKEN; echo
fi
export CLOUDFLARE_API_TOKEN
W="$PWD/game-server/node_modules/.bin/wrangler"
# The server goes first, then the site.
(cd game-server && "$W" deploy) || fail "the game server was not published. The live site has not changed"
CODE=000
for _ in 1 2 3 4 5 6 7 8 9 10; do
  CODE=$(curl -s -o /dev/null -w '%{http_code}' "$SERVER/cards/shed/daily?day=$(date -u +%F)" || true)
  [ "$CODE" = 200 ] && break
  sleep 3
done
# The new daily board has to answer before the website may use it.
[ "$CODE" = 200 ] || fail "the game server answered $CODE. The website has not changed"
(cd frontend && "$W" deploy) || fail "the website was not published"

echo "6/6 Saving to GitHub"
git rm -q --cached --ignore-unmatch "$SELF"
git add -A -- . ":!$SELF"
git diff --cached --quiet || git commit -qm "Computer players: ordinary names, no BOT tag"
rm -f "$SELF"
git push -q || echo "Published, but not saved to GitHub. Tell Claude."
echo
echo "DONE: https://mercydeck.com"
exit 0
__PATCH__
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
YF8AAA==
