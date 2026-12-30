#!/usr/bin/env bash
set -eu
if [[ -x .data/dev/java25/bin/java ]]; then
  export JAVA_HOME="$PWD/.data/dev/java25"
  export PATH="$JAVA_HOME/bin:$PATH"
fi
export FIREBASE_EMULATORS_PATH="${FIREBASE_EMULATORS_PATH:-$PWD/.data/firebase/emulators}"
mkdir -p "$FIREBASE_EMULATORS_PATH"
export WEB_APP_ENV=local WEB_APP_FIREBASE_PROJECT=demo-web-app
# Opt-in local persistence only for interactive development. CI/exec stays isolated.
state=.data/dev/firebase-state
if [[ "$1" == start && -f .data/dev/persist-emulators ]]; then
  umask 077
  args=("--export-on-exit=$state")
  if [[ -f "$state/firebase-export-metadata.json" ]]; then
    args+=("--import=$state")
  fi
  exec firebase emulators:start --project demo-web-app --only auth,firestore,storage "${args[@]}" "${@:2}"
fi
exec firebase "emulators:$1" --project demo-web-app --only auth,firestore,storage "${@:2}"
