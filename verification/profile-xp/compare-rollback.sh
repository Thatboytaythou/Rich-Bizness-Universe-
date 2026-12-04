#!/usr/bin/env bash
set -euo pipefail
test "$#" = 2
cid=$1; tag=$2
for side in before after; do
  docker exec "$cid" test -s "/tmp/rb-$tag-$side.sql"
  docker exec "$cid" test -f "/tmp/rb-$tag-$side.ok"
  docker exec "$cid" cat "/tmp/rb-$tag-$side.sql" | sed -E '/^\\(un)?restrict /d' > "/tmp/rb-$tag-$side.normalized"
done
cmp -s "/tmp/rb-$tag-before.normalized" "/tmp/rb-$tag-after.normalized" || { echo "ROLLBACK_DUMP_MISMATCH: $tag"; exit 1; }
sha256sum "/tmp/rb-$tag-before.normalized" "/tmp/rb-$tag-after.normalized"
echo "TRANSACTION_ROLLBACK_PASS: $tag complete synthetic schema and row dump unchanged"
rm -f "/tmp/rb-$tag-before.normalized" "/tmp/rb-$tag-after.normalized"
