#!/usr/bin/env bash
set -eu
if [[ -x .data/dev/java25/bin/java ]]; then
  export JAVA_HOME="$PWD/.data/dev/java25"
  export PATH="$JAVA_HOME/bin:$PATH"
fi
export FIREBASE_EMULATORS_PATH="${FIREBASE_EMULATORS_PATH:-$PWD/.data/firebase/emulators}"
mkdir -p "$FIREBASE_EMULATORS_PATH"
exec firebase "emulators:$1" --project demo-web-app --only auth,firestore,storage "${@:2}"
