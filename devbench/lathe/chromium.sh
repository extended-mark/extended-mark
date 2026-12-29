# Chromium for the browser tests on a build machine, where there is no root: its packages unpacked into .apt,
# and .apt/env to read before the tests.
set -e
A=$PWD/.apt
mkdir -p $A/state/lists/partial $A/cache/archives/partial $A/root
O="-o Dir::State=$A/state -o Dir::State::status=/var/lib/dpkg/status -o Dir::Cache=$A/cache -o Debug::NoLocking=1"
apt-get $O update -qq
apt-get $O install -y -qq --download-only --no-install-recommends chromium >/dev/null
for f in $A/cache/archives/*.deb; do dpkg -x $f $A/root; done
L=$A/root/usr/lib/x86_64-linux-gnu
{
  echo "export LD_LIBRARY_PATH=$L:$L/pulseaudio:$A/root/lib/x86_64-linux-gnu"
  echo "export XTMD_CHROMIUM=$A/root/usr/lib/chromium/chromium"
} > $A/env
. $A/env
$XTMD_CHROMIUM --version
