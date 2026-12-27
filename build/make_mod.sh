#!/bin/sh
# Builds the Fabric mod. Written against intermediary names (FabricMC/yarn, branch 1.21.11);
# mod/stubs holds only the signatures, the game supplies the real classes.
set -e
cd "$(dirname "$0")/.."
T=$(mktemp -d)
javac -nowarn --release 21 -encoding UTF-8 -d $T/stubs $(find mod/stubs -name '*.java')
javac --release 21 -encoding UTF-8 -cp $T/stubs -d $T/mod $(find mod/src -name '*.java')
cp mod/resources/* $T/mod/
cp build/icon.png $T/mod/icon.png
rm -f src/client/billur-menu.jar
jar --create --file src/client/billur-menu.jar -C $T/mod .
