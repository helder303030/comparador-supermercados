#!/usr/bin/env bash
# Ensaios da sincronização entre telemóveis, com um Firebase a fingir nesta máquina (precisa de Java). Nunca toca nos dados verdadeiros.
set -eu
aqui="$(cd "$(dirname "$0")" && pwd)"; raiz="$aqui/../.."
pasta="${PASTA_FIREBASE:-${TMPDIR:-/tmp}/ensaios-firebase}"; mkdir -p "$pasta"; cd "$pasta"
[ -d node_modules/firebase-tools ] || npm install --no-audit --no-fund firebase-tools@13 >/dev/null
sed "s/EMAIL-1@gmail.com/a@teste.pt/; s/EMAIL-2@gmail.com/b@teste.pt/" "$raiz/firestore.rules" > firestore.rules # contas a fingir
echo '{"firestore":{"rules":"firestore.rules"},"emulators":{"auth":{"port":9099,"host":"127.0.0.1"},"firestore":{"port":8085,"host":"127.0.0.1"},"ui":{"enabled":false},"hub":{"port":4401},"logging":{"port":4501},"singleProjectMode":false}}' > firebase.json
npx firebase emulators:exec --only auth,firestore --project comparador-supermercados-751ee "NUVEM=1 AO_MESMO_TEMPO=1 node '$aqui/../correr.mjs'"
