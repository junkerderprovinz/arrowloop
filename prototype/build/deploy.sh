#!/bin/bash
# deploy.sh <round>
cd D:/claude/arbeit/al-399; R=$1; B="ssh -o BatchMode=yes -p 1004 root@192.168.10.10"
tar cf - site Dockerfile | $B "bash /boot/config/build-slot.sh docker exec -i TrialYard docker build -q -t al-399:r$R -" 2>&1 | tail -1
tar cf - -C pw . | $B "bash /boot/config/build-slot.sh docker exec -i TrialYard docker build -q -t pinnwand-proxy:al-399-r$R -" 2>&1 | tail -1
$B "T='docker exec TrialYard docker'; \$T rm -f al-399 al-399-notes >/dev/null 2>&1
run() { \$T run -d --name \$1 --restart unless-stopped --network testbank -l traefik.enable=true -l traefik.http.services.\$1.loadbalancer.server.port=\$2 -l trialyard.keep=true -l trialyard.name=\$1 \$3 >/dev/null; }
run al-399 8120 al-399:r$R; run al-399-notes 8080 pinnwand-proxy:al-399-r$R; \$T ps --filter name=al-399 --format '{{.Names}} {{.Image}} {{.Status}}'"
