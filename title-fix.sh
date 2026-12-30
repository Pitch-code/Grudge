#!/usr/bin/env bash
# Page title and preview text update: checks everything first, then publishes.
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
if grep -q 'MercyDeck - Free card games in your browser' frontend/index.html; then
  echo "    already added"
else
  sed -n '/^__PATCH__$/,$p' "$0" | tail -n +2 | base64 -d | gunzip > /tmp/title.patch || fail "the file is incomplete, upload it again"
  echo "6bd23af3392c948aa976a040a1a6a1dee4b552d9b0fb68666f058f090d1eac5b  /tmp/title.patch" | sha256sum -c --quiet || fail "the file is incomplete, upload it again"
  git apply --check /tmp/title.patch || fail "the code here is different from GitHub"
  git apply /tmp/title.patch
fi

echo "2/6 Checking packages"
[ -d frontend/node_modules/vite ] || (cd frontend && npm ci --no-audit --no-fund >/dev/null)
[ -x game-server/node_modules/.bin/wrangler ] || (cd game-server && npm install --no-audit --no-fund >/dev/null)

echo "3/6 Testing (about 10 seconds)"
(cd frontend && npx vitest run ../shared/__tests__/rummy.test.ts ../game-server/src/social.test.ts ../shared/__tests__/gin.test.ts ../shared/__tests__/shed.test.ts ../shared/__tests__/watchers.test.ts ../shared/__tests__/durak.test.ts ../shared/__tests__/hearts.test.ts ../shared/__tests__/eights.test.ts ../shared/__tests__/computerNames.test.ts) > /tmp/title-test.log 2>&1 || { tail -30 /tmp/title-test.log; fail "a test failed"; }

echo "4/6 Building"
(cd game-server && npx tsc --noEmit)
(cd frontend && npm run build) > /tmp/title-build.log 2>&1 || { tail -30 /tmp/title-build.log; fail "the build failed"; }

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
git diff --cached --quiet || git commit -qm "Page title and link preview text without the trademark"
rm -f "$SELF"
git push -q || echo "Published, but not saved to GitHub. Tell Claude."
echo
echo "DONE: https://mercydeck.com"
exit 0
__PATCH__
H4sIAKm3NGsC/91XTXPbNhC961dsdelBJCXLH0o0iUcZfyWH2BkraQ+dTgYiQRIjkmABMCo70//e
XZASIVuyFbeX1AeRBBaL3bfvLeBIxDH4fiIMsGGsZGF4EQ1FEfE/g9TkGSx2jfbsK7DXo/Hr+FUQ
hNFkEU4mcDQanZ2c9Hzf3+2tNxgM9niczcA/OvGOTmHQPGazHvSA/t78hP4+KZEzVcP86g7jPW9n
jDAZP//IVVhf8nA5hXkqV1BIKIWpgzfDZr7nW+OcGwYFy/nbfsR1qERphCz6ENpozNv+p4zV8OX2
Dm4lWJ8gi0wU3INYcQ6igFpWChZKrjRXAdxLmWuIpYKqBCNhPEJDgYlpD7hIUgMLaTTNLDgzHlwq
tkKMPNCGhUtRJMCKCEzKYXzqh0xFkNtdVZXxgIKI5KrIJIuCPgzPe4PDsrimWK23BK30w7CnwHAD
k2Zca4goIjLz4EKxv2q4orAx/PecKXpeVootPYSVRx7coCuK+HQ0gvsqz+sALGRt0oBAUDKhzMvK
EECPUoCHKSx5vZIq0k78suRFA4QH3fumFM7QJkkPk6sMy7qRjfkGasfYZn3WPqkeocwwdiURd2PQ
oCuDuyzeAhbyKjOixPy52p0bQ5SlcjLb8LSxd9h9R0ndKFamMIRrFvKFlEuH59ZrqTB3ZWqEKJma
uuSO6xVfaGH4w0C2llQqc1akxpR6OhzaXCMMKsC6Da0Df9+epKZd+YAPj7Vz11aA+Pik2900ftfg
3bLWwX0lTLq9ExVKTxt5nTkymy9FCVffuKolBXJhq3zfVrnlrvXmEJglTBTaPCZyJhOkv+J/VELx
x4o8GKhn5Pmk3x9a8FuZYDNP+LNslIlvDYOySJ53N12JyKSO06PxaHTAstT2amfd2XGzjM6k47H3
Cgb2l06kjWI/I3Ew5YcabZRvmskpFcXxqxFCPMO+Zkwl/GsLwfCJ9S9R7LaH/06y237/F5o9HKrv
FO0hWP1Qx/Q6lZfK1hHO3KgqNBXWAy6ZYVP4RURc3hBLSEukuZNjbwID+7vWHEB/Zo+8KfQ3C/re
ZpLCpLnuiO3mWIahF8zw28boN6e0DeP7nrMSLqgo1v/vXqMAdOIW0d0HhMZKWdo3Vw6H9SZlBuiG
oGFRW8wt60HGVgv2rvrzVd6Jwv9OPXiQUqH1ipXotYBJO6CkYRSpHUQnNMYzkYvCDgOGNT61gWq8
xXKW+UZs32jsrXbs4422+UaO4YDG3eGbhncfAvhgKHW6wePdJUI22F0Kic84FplAvKNGqR8ZhpoF
WJHBvwDTutrc5qwicGOsreD6MBxeAsM66d0t5iUYrFlJvR1z39PUO7tGcnstt7TWrUp4oRqud2wm
kjt3Vvy8YLpiGb1ds1xkNRGeBDg5IQHa310C/JUv5nTZPEx+zyW6R2G2ZXXMaPlgueHvOEo8+q9v
3cXsh23+Hnb/PXVteNzfR8q2ZW436TYK5M4msq32edDGO7nUb/D6u+2UwyYWap3/AAwymjejDwAA
