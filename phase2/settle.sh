set -euo pipefail
source env.sh
node round.mjs commit | tee commit.log
node proof.mjs
for i in {1..12}; do
 sleep 5
 if node verify.mjs final > verify.log 2>&1; then cat verify.log; exit 0; fi
done
cat verify.log
exit 1
